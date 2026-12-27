package dev.folio

import android.graphics.*
import android.net.Uri
import android.os.Bundle
import android.content.Intent
import androidx.activity.ComponentActivity
import androidx.activity.compose.*

import androidx.activity.result.contract.ActivityResultContracts.*
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.material3.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.automirrored.filled.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.Alignment
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider

import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import kotlinx.coroutines.*
import java.io.File

data class Page(val file:File?,val index:Int=0,val rotation:Int=0,val marks:List<Mark> = emptyList(),val filter:String="Original")

fun filtered(bitmap:Bitmap,filter:String):Bitmap {
    if(filter=="Original") return bitmap
    val matrix=ColorMatrix()
    if(filter=="Gray" || filter=="Mono") matrix.setSaturation(0f)
    val k=when(filter){"Invert" -> -1f;"Mono" -> 12f;"Enhance" -> 1.45f;else -> 1f}
    val b=(1-k)*127.5f
    matrix.postConcat(ColorMatrix(floatArrayOf(k,0f,0f,0f,b,0f,k,0f,0f,b,0f,0f,k,0f,b,0f,0f,0f,1f,0f)))
    return Bitmap.createBitmap(bitmap.width,bitmap.height,Bitmap.Config.ARGB_8888).also {
        Canvas(it).drawBitmap(bitmap,0f,0f,Paint().apply{colorFilter=ColorMatrixColorFilter(matrix)})
    }
}

class MainActivity:ComponentActivity(){
    override fun onCreate(savedInstanceState:Bundle?){
        super.onCreate(savedInstanceState)
        com.tom_roush.pdfbox.android.PDFBoxResourceLoader.init(applicationContext)
        setContent {
            val scheme=if(isSystemInDarkTheme()) darkColorScheme(primary=Color(0xff75e1c4)) else lightColorScheme(primary=Color(0xff006954),secondaryContainer=Color(0xffc6f6e5),surface=Color(0xfff7faf8))
            MaterialTheme(colorScheme=scheme){ Surface(Modifier.fillMaxSize()){ Studio() } }
        }
    }

    @Composable fun Studio(){
        val scope=rememberCoroutineScope()
        var doc by remember { mutableStateOf(emptyList<Page>()) }
        var pos by remember { mutableIntStateOf(0) }
        var tab by remember { mutableStateOf("Home") }
        var mode by remember { mutableStateOf("Edit") }
        var error by remember { mutableStateOf("") }
        var busy by remember { mutableStateOf(false) }
        var job by remember { mutableStateOf<Job?>(null) }
        var output by remember { mutableStateOf<File?>(null) }
        var report by remember { mutableStateOf("") }
        var password by remember { mutableStateOf("") }
        var code by remember { mutableStateOf("") }; var query by remember { mutableStateOf("") }
        var range by remember { mutableStateOf("") }
        var revision by remember { mutableIntStateOf(0) }; var favorite by remember { mutableStateOf(false) }
        val prefs=remember { getSharedPreferences("library",0) }
        val folder=remember { File(filesDir,"Library").apply{mkdirs()} }
        val undo=remember { mutableStateListOf<Pair<List<Page>,Int>>() }
        val redo=remember { mutableStateListOf<Pair<List<Page>,Int>>() }
        fun commit(list:List<Page>,i:Int=pos){
            if(list.isEmpty()) return
            if(doc.isNotEmpty()) undo.add(doc to pos)
            if(undo.size>40) undo.removeAt(0)
            redo.clear()
            doc=list
            pos=i.coerceIn(list.indices)
            tab="Studio"
        }
        fun replace(page:Page)=commit(doc.toMutableList().apply{set(pos,page)})
        fun work(block:suspend ()->Unit){
            if(busy)return
            busy=true
            job=scope.launch {
                try{block()}catch(e:Exception){if(e !is CancellationException)error=e.message?:"Operation failed"}
                finally{busy=false}
            }
        }
        fun importFiles(uris:List<Uri>){
            if(uris.isEmpty())return
            work {
                val added=withContext(Dispatchers.IO){
                    uris.flatMap { uri ->
                        val image=contentResolver.getType(uri)?.startsWith("image/")==true
                        val f=File.createTempFile("Import-",if(image)".jpg" else ".pdf",folder)
                        try {
                            requireNotNull(contentResolver.openInputStream(uri)).use{src->f.outputStream().use{src.copyTo(it)}}
                            val name=contentResolver.query(uri,null,null,null,null)?.use{c->if(c.moveToFirst()) c.getString(c.getColumnIndexOrThrow("_display_name")) else null}
                            prefs.edit().putString(f.name,name?:f.name).apply()
                            pages(f)
                        }catch(e:Exception){f.delete();throw e}
                    }
                }
                commit(doc+added,doc.size)
            }
        }
        LaunchedEffect(Unit){withContext(Dispatchers.IO){ listOf("share","captures").flatMap{ File(cacheDir,it).listFiles().orEmpty().toList() }.filter{System.currentTimeMillis()-it.lastModified()>86400000L}?.forEach{it.delete()} };intent.data?.takeIf{it.scheme=="content"}?.let{importFiles(listOf(it))}}
        val picker=rememberLauncherForActivityResult(OpenMultipleDocuments()){importFiles(it)}
        fun open()=picker.launch(arrayOf("application/pdf","image/jpeg","image/png"))
        var scanning by remember { mutableStateOf(false) }
        fun scan(){scanning=true}
        val save=rememberLauncherForActivityResult(CreateDocument("*/*")){uri->
            val f=output
            if(uri!=null && f!=null) work{
                withContext(Dispatchers.IO){requireNotNull(contentResolver.openOutputStream(uri)).use{dest->f.inputStream().use{it.copyTo(dest)}}}
                output=null
            }
        }
        fun prepare(ext:String="pdf",quality:Int=0,selected:List<Page> = doc,recognized:String?=null){
            work {
                val f=withContext(Dispatchers.IO){
                    val file=File.createTempFile("Folio-",".$ext",File(cacheDir,"share").apply{mkdirs()})
                    when(ext){
                        "pdf" -> export(selected,file,password,quality)
                        "txt" -> file.writeText(recognized?:selected.joinToString("\n"){extract(it)})
                        else -> file.outputStream().use{require(render(doc[pos],1800).compress(if(ext=="png") Bitmap.CompressFormat.PNG else Bitmap.CompressFormat.JPEG,92,it))}
                    }
                    file
                }
                val size=selected.mapNotNull{it.file}.distinct().sumOf{it.length()}
                report="${f.length()} bytes"+if(size>0 && quality>0)" · ${100-f.length()*100/size}% smaller than source files" else ""
                output=f
            }
        }
        if(scanning){
            Scanner(folder,doc.size,(pos+1).coerceAtMost(doc.size),{scanning=false}){at,added->
                commit(doc.toMutableList().apply{addAll(at,added)},at)
                mode="Edit"
                revision++
                scanning=false
            }
            return
        }
        BackHandler(tab!="Home"){tab="Home"}
        Column(Modifier.systemBarsPadding().imePadding().fillMaxSize()){
            if(busy) LinearProgressIndicator(Modifier.fillMaxWidth())
            if(tab!="Studio"){
                Column(Modifier.weight(1f).padding(20.dp)){
                    Text("FOLIO    /    "+tab.uppercase(),color=MaterialTheme.colorScheme.primary,style=MaterialTheme.typography.labelLarge)
                    Spacer(Modifier.height(24.dp))
                    if(doc.isNotEmpty()) Button({tab="Studio"},Modifier.fillMaxWidth()){Text("Resume workspace · ${doc.size} pages")}
                    if(tab=="Settings"){
                        Text("Private storage",style=MaterialTheme.typography.headlineMedium)
                        Text("Imports stay on this device until deleted. Camera scans are processed on device. Save a copy before leaving the app. Edit history lives in memory.")
                    }else{
                        Text(if(tab=="Home")"Your desk" else "Documents",style=MaterialTheme.typography.headlineLarge)
                        Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){
                            Button({open()}){Text(if(doc.isEmpty())"Open files" else "Append files")}
                            OutlinedButton({commit(doc+Page(null),doc.size)}){Text("+ Blank page")}
                        }
                        OutlinedTextField(query,{query=it},label={Text("Search local imports")},modifier=Modifier.fillMaxWidth())
                        FilterChip(favorite,{favorite=!favorite},{Text("Favorites")})
                        val imports=remember(revision,tab){folder.listFiles()}; LazyColumn{
                            items(imports.orEmpty().sortedByDescending{it.lastModified()}.filter{prefs.getString(it.name,it.name)!!.contains(query,true)&&(!favorite||prefs.getBoolean("*"+it.name,false))}){f->
                                var star by remember(f){mutableStateOf(prefs.getBoolean("*"+f.name,false))}
                                ListItem(headlineContent={Text(prefs.getString(f.name,f.name)!!)},supportingContent={Text("${f.length()/1024} KB")},trailingContent={
                                    Row{
                                        IconButton({star=!star;prefs.edit().putBoolean("*"+f.name,star).apply()}){Icon(if(star)Icons.Default.Star else Icons.Default.StarBorder,"Favorite")}
                                        IconButton({if(f.delete()) revision++},enabled=doc.none{it.file==f}){Icon(Icons.Default.Delete,"Delete import")}
                                    }
                                },modifier=Modifier.clickable{work{val added=withContext(Dispatchers.IO){pages(f)};commit(doc+added,doc.size)}})
                            }
                        }
                    }
                }
                NavigationBar{
                    listOf("Home","Documents","Scan","Tools","Settings").forEachIndexed{i,t->
                        NavigationBarItem(tab==t,{when(t){"Scan"->scan();"Tools"->{mode="Export";if(doc.isEmpty())open() else tab="Studio"};else->tab=t}},
                            {Icon(listOf(Icons.Default.Home,Icons.Default.Folder,Icons.Default.DocumentScanner,Icons.Default.Build,Icons.Default.Settings)[i],t)},label={Text(t,style=MaterialTheme.typography.labelSmall)})
                    }
                }
            }else if(doc.isNotEmpty()){
                val page=doc[pos]
                Row(verticalAlignment=Alignment.CenterVertically){
                    IconButton({tab="Home"}){Icon(Icons.Default.Home,"Home")}
                    IconButton({redo.add(doc to pos);val item=undo.removeAt(undo.lastIndex);doc=item.first;pos=item.second},enabled=undo.isNotEmpty()){Icon(Icons.AutoMirrored.Filled.Undo,"Undo")}
                    IconButton({undo.add(doc to pos);val item=redo.removeAt(redo.lastIndex);doc=item.first;pos=item.second},enabled=redo.isNotEmpty()){Icon(Icons.AutoMirrored.Filled.Redo,"Redo")}
                    Spacer(Modifier.weight(1f))
                    TextButton({mode="Close"}){Text("Close")}
                    Button({prepare()}){Text("Save PDF")}
                }
                LazyRow(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(6.dp)){
                    itemsIndexed(doc){i,p->
                        val thumb by produceState<Bitmap?>(null,p){value=null;value=withContext(Dispatchers.IO){runCatching{render(p,110)}.getOrNull()}}
                        Box(Modifier.size(54.dp,70.dp).border(2.dp,if(i==pos)MaterialTheme.colorScheme.primary else Color.LightGray).clickable{pos=i}.padding(3.dp)){
                            thumb?.let{Image(it.asImageBitmap(),"Page ${i+1}",Modifier.fillMaxSize())}
                            Text("${i+1}",Modifier.background(Color.Black),Color.White,style=MaterialTheme.typography.labelSmall)
                        }
                    }
                }
                Row(Modifier.horizontalScroll(rememberScrollState())){
                    listOf("Edit","Pages","Filters","Export","Codes","Merge","Scan").forEach{t->FilterChip(mode==t,{when(t){"Merge"->open();"Scan"->scan();else->mode=t}},{Text(t)})}
                }
                val source=if(mode=="Edit")page.copy(marks=emptyList()) else page
                key(source){
                    val base by produceState<Bitmap?>(null){
                        try{value=withContext(Dispatchers.IO){render(source,1250)}}catch(e:Exception){if(e !is CancellationException) error=e.message?:"Cannot render"}
                    }
                    Box(Modifier.weight(1f).fillMaxWidth()){
                        base?.let{if(mode=="Edit") Editing(page,it,::replace) else Image(it.asImageBitmap(),"Preview",Modifier.fillMaxSize())}
                    }
                }
                if(mode=="Codes"){
                    OutlinedTextField(code,{code=it},label={Text("QR or barcode text")},maxLines=3)
                    Row{
                        TextButton({work{code=withContext(Dispatchers.Default){decodeCode(page)}}}){Text("Read page")}
                        Button({work{
                            val mark=withContext(Dispatchers.Default){qr(code)}
                            replace(page.copy(marks=page.marks+mark))
                            mode="Edit"
                        }},enabled=code.isNotBlank()){Text("Insert QR")}
                    }
                }
                if(mode=="Pages"){
                    Row(Modifier.horizontalScroll(rememberScrollState())){
                        fun move(i:Int){if(i in doc.indices)commit(doc.toMutableList().apply{add(i,removeAt(pos))},i)}
                        TextButton({move(pos-1)}){Text("Earlier")}
                        TextButton({move(pos+1)}){Text("Later")}
                        TextButton({replace(page.copy(rotation=(page.rotation+90)%360,marks=rotateMarks(page.marks)))}){Text("Rotate")}
                        TextButton({commit(doc.toMutableList().apply{add(pos,page)})}){Text("Duplicate")}
                        TextButton({commit(doc.toMutableList().apply{removeAt(pos)})},enabled=doc.size>1){Text("Delete")}
                        TextButton({commit(doc.reversed(),doc.lastIndex-pos)}){Text("Reverse")}
                        TextButton({commit(doc.toMutableList().apply{add(pos+1,Page(null))},pos+1)}){Text("Insert blank")}
                    }
                    OutlinedTextField(range,{range=it},label={Text("Extract pages e.g. 1-3,5")},trailingIcon={TextButton({
                        try{
                            val chosen=range.split(",").flatMap{part->
                                val ends=part.trim().split("-").map{it.toInt()-1}
                                require(ends.size<=2 && ends.all{it in doc.indices} && ends.first()<=ends.last())
                                (ends.first()..ends.last()).map{doc[it]}
                            }
                            prepare(selected=chosen)
                        }catch(e:Exception){error="Check page numbers"}
                    }){Text("Extract")}})
                }
                if(mode=="Filters") Row(Modifier.horizontalScroll(rememberScrollState())){
                    listOf("Original","Gray","Mono","Enhance","Invert").forEach{f->FilterChip(page.filter==f,{replace(page.copy(filter=f))},{Text(f)})}
                    TextButton({commit(doc.map{it.copy(filter=page.filter)})}){Text("Apply to all")}
                }
                if(mode=="Export"){
                    OutlinedTextField(password,{password=it},label={Text("Optional PDF password")},singleLine=true,visualTransformation=androidx.compose.ui.text.input.PasswordVisualTransformation())
                    Text("Compression flattens all pages. Images and OCR use the current page.",style=MaterialTheme.typography.bodySmall)
                    Row(Modifier.horizontalScroll(rememberScrollState())){
                        listOf("Low","Balanced","High").forEachIndexed{i,label->TextButton({prepare(quality=listOf(90,68,40)[i])}){Text(label)}}
                        listOf("jpg","png","txt").forEach{ext->TextButton({prepare(ext)}){Text(if(ext=="txt")"Source text" else ext.uppercase())}}
                        TextButton({work{
                            val bitmap=withContext(Dispatchers.IO){render(page,1600)}
                            val client=TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
                            client.process(InputImage.fromBitmap(bitmap,0)).addOnSuccessListener{
                                if(it.text.isBlank()) error="No text detected" else prepare("txt",recognized=it.text)
                            }.addOnFailureListener{error=it.message?:"Recognition failed"}.addOnCompleteListener{client.close()}
                        }}){Text("OCR to TXT")}
                    }
                }
                if(mode=="Close")AlertDialog(onDismissRequest={mode="Edit"},title={Text("Discard workspace and undo history?")},confirmButton={TextButton({
                    doc=emptyList();undo.clear();redo.clear();pos=0;mode="Edit";tab="Home";password="";range="";code=""
                }){Text("Discard")}},dismissButton={TextButton({mode="Edit"}){Text("Keep editing")}})
            }
        }
        if(busy) AlertDialog(onDismissRequest={},title={Text("Processing…")},confirmButton={TextButton({job?.cancel()}){Text("Cancel")}})
        if(error.isNotEmpty()) AlertDialog(onDismissRequest={error=""},text={Text(error)},confirmButton={TextButton({error=""}){Text("OK")}})
        output?.let{f->
            AlertDialog(onDismissRequest={output=null},title={Text("Export ${f.extension.uppercase()}")},text={Text(report)},confirmButton={Button({save.launch("Folio.${f.extension}")}){Text("Save copy")}},dismissButton={
                TextButton({
                    val uri=FileProvider.getUriForFile(this,"dev.folio.files",f)
                    startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).apply{
                        type=android.webkit.MimeTypeMap.getSingleton().getMimeTypeFromExtension(f.extension)
                        putExtra(Intent.EXTRA_STREAM,uri)
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    },"Share copy"))
                }){Text("Share")}
            })
        }
    }
}



