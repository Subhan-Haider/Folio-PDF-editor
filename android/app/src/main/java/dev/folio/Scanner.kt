package dev.folio

import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts.OpenMultipleDocuments
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.platform.LocalContext
import kotlinx.coroutines.*
import java.io.File

@Composable
fun Scanner(folder:File,docSize:Int,position:Int,onExit:()->Unit,onInsert:(Int,List<Page>)->Unit){
    val context=LocalContext.current
    val scope=rememberCoroutineScope()
    val temp=remember { File(context.cacheDir,"captures").apply{mkdirs()} }
    val originals=remember { mutableSetOf<File>() }
    DisposableEffect(Unit){onDispose{originals.forEach{it.delete()}}}
    var items by remember { mutableStateOf(emptyList<ScanItem>()) }
    var mode by remember { mutableStateOf(scanModes.first()) }
    var review by remember { mutableStateOf(false) }
    var start by remember { mutableIntStateOf(0) }
    var replacing by remember { mutableIntStateOf(-1) }
    var busy by remember { mutableStateOf(false) }
    var discard by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf("") }
    var decoded by remember { mutableStateOf(false) }
    fun runTask(action:suspend ()->Unit){
        if(busy)return
        busy=true
        scope.launch {
            try { action() }
            catch(e:Exception){if(e !is CancellationException){android.util.Log.w("FolioScan",e.javaClass.simpleName);message=e.message?:"Scan failed"}}
            finally {busy=false}
        }
    }
    fun accept(file:File?=null,uris:List<Uri> = emptyList()){
        if(file==null && uris.isEmpty())return
        val kind=mode
        runTask {
            val files=if(file!=null) listOf(file) else withContext(Dispatchers.IO){
                val pending=mutableListOf<File>()
                try {
                    for(uri in uris){
                        val f=File.createTempFile("gallery-",".jpg",temp)
                        pending.add(f)
                        requireNotNull(context.contentResolver.openInputStream(uri)).use{src->f.outputStream().use{src.copyTo(it)}}
                    }
                    pending
                }catch(e:Exception){pending.forEach{it.delete()};throw e}
            }
            originals.addAll(files)
            if(kind==scanModes.last()){
                message=withContext(Dispatchers.Default){
                    files.joinToString("\n"){f->
                        val b=loadScan(f,1800)
                        try{readCode(b)}finally{b.recycle()}
                    }
                }
                decoded=true
                return@runTask
            }
            val added=withContext(Dispatchers.Default){files.flatMap{inspectScan(it,kind)}}
            val old=replacing
            start=if(old<0)items.size else old
            items=items.toMutableList().apply{
                if(old>=0){
                    val previous=removeAt(old)
                    if(previous.mode=="Book" && kind=="Book"){
                        val sibling=indexOfFirst{it.file==previous.file}
                        if(sibling>=0){removeAt(sibling);start=minOf(old,sibling)}
                    }
                }
                addAll(start,added)
            }
            replacing=-1
            review=old>=0 || uris.isNotEmpty() || when(kind){
                "Batch"->false
                "ID Card"->items.asReversed().takeWhile{it.mode=="ID Card"}.size%2==0
                else->true
            }
        }
    }
    val gallery=rememberLauncherForActivityResult(OpenMultipleDocuments()){accept(uris=it)}
    fun leave(){
        if(busy)return
        if(items.isEmpty())onExit()
        else if(!review){replacing=-1;review=true}
        else discard=true
    }
    BackHandler { leave() }
    if(review && items.isNotEmpty()){
        ScanReview(items,start,docSize,position,{items=it},{index->
            mode=items[index].mode
            replacing=index
            review=false
        },{review=false;replacing=-1},{at->
            runTask {
                val scans=withContext(Dispatchers.IO){saveScans(items,folder)}
                onInsert(at.coerceIn(0,docSize),scans)
            }
        },::leave)
        if(busy) AlertDialog(onDismissRequest={},title={Text("Preparing scans")},text={LinearProgressIndicator()},confirmButton={})
    }else{
        CameraScreen(mode,{mode=it},items.size,busy||message.isNotEmpty(),{accept(file=it)},
            {gallery.launch(arrayOf("image/*"))},{if(items.isNotEmpty()){review=true;replacing=-1}},::leave)
    }
    if(discard)AlertDialog(onDismissRequest={discard=false},title={Text("Discard these scans?")},
        text={Text("Your open document will stay unchanged.")},
        confirmButton={TextButton(onExit){Text("Discard")}},dismissButton={TextButton({discard=false}){Text("Keep scans")}})
    if(message.isNotEmpty()){
        fun close(){message="";decoded=false}
        AlertDialog(onDismissRequest=::close,title={Text(if(decoded)"Code found" else "Scan unavailable")},
            text={SelectionContainer{Text(message)}},confirmButton={TextButton(::close){Text("OK")}})
    }
}

