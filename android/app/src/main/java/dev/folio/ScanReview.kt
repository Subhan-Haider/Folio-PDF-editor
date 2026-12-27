package dev.folio

import android.graphics.Bitmap
import androidx.compose.foundation.*
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.conflate
import kotlin.math.roundToInt



// Keep the four-point transform convex, clockwise and away from singularities.
internal fun validCrop(p:List<Offset>) = p.size == 4 && p.all { it.x in 0f..1f && it.y in 0f..1f } &&
    p.indices.all {
        val a=p[(it+1)%4]-p[it]
        val b=p[(it+2)%4]-p[(it+1)%4]
        a.x*b.y-a.y*b.x > .002f
    }

@Composable
private fun CornerEditor(source:Bitmap, points:List<Offset>, update:(List<Offset>)->Unit) {
    val latest by rememberUpdatedState(points)
    val change by rememberUpdatedState(update)
    val image=remember(source){source.asImageBitmap()}
    var active by remember {mutableIntStateOf(-1)}
    Box(Modifier.padding(16.dp).aspectRatio(image.width.toFloat()/image.height)){
        Image(image,"Original scan",Modifier.fillMaxSize())
        Canvas(Modifier.matchParentSize().pointerInput(source) {
            fun px(p:Offset)=Offset(p.x*size.width,p.y*size.height)
            var delta=Offset.Zero
            detectDragGestures(onDragStart={touch->
                active=latest.indices.minByOrNull{(px(latest[it])-touch).getDistance()} ?: -1
                if(active>=0) {
                    delta=px(latest[active])-touch
                    if(delta.getDistance()>48.dp.toPx())active=-1
                }
            },onDragCancel={active=-1},onDragEnd={active=-1}) { event,_ ->
                if(active>=0) {
                    event.consume()
                    val pos=event.position+delta
                    val candidate=latest.toMutableList()
                    candidate[active]=Offset((pos.x/size.width).coerceIn(0f,1f),(pos.y/size.height).coerceIn(0f,1f))
                    if(validCrop(candidate)) change(candidate)
                }
            }
        }) {
            val p=points.map{Offset(it.x*size.width,it.y*size.height)}
            val path=Path().apply{
                moveTo(p.first().x,p.first().y)
                p.drop(1).forEach{lineTo(it.x,it.y)}
                close()
            }
            val mint=Color(0xff56f7cb)
            drawPath(Path().apply {
                fillType=PathFillType.EvenOdd
                addRect(androidx.compose.ui.geometry.Rect(Offset.Zero,size))
                addPath(path)
            },Color.Black.copy(alpha=.54f))
            drawPath(path,Color.Black.copy(alpha=.44f),style=Stroke(4.dp.toPx()))
            drawPath(path,mint,style=Stroke(2.dp.toPx()))
            p.forEachIndexed { i,point ->
                drawCircle(Color.White,if(i==active)14.dp.toPx() else 10.dp.toPx(),point)
                drawCircle(Color(0xff006954),6.dp.toPx(),point)
            }
        }
    }
}

@Composable
private fun ScanPreview(item:ScanItem,crop:Boolean,update:(List<Offset>)->Unit) {
    var source by remember(item.file){mutableStateOf<Bitmap?>(null)}
    var result by remember(item.file){mutableStateOf<Bitmap?>(null)}
    var failure by remember(item.file){mutableStateOf(false)}
    var pending by remember(item.file){mutableStateOf(true)}
    val latest by rememberUpdatedState(item)
    LaunchedEffect(item.file) {
        try {
            val base=withContext(Dispatchers.IO){loadScan(item.file,1280)}
            source=base
            // Keep at most one native transform running during continuous slider gestures.
            snapshotFlow { latest }.conflate().collect { request ->
                pending=true
                try {
                    val next=withContext(Dispatchers.Default){
                        processScan(base,request.corners,request.adjust)
                    }
                    result=next
                    failure=false
                }catch(e:CancellationException){throw e}
                catch(_:Exception){failure=true}
                pending=false
            }
        }catch(e:CancellationException){throw e}
        catch(_:Exception){failure=true;pending=false}
    }
    val original=source
    val preview=result
    Box(Modifier.fillMaxSize().background(Color(0xff15201f)),contentAlignment=Alignment.Center){
        when {
            crop && original!=null -> CornerEditor(original,item.corners,update)
            failure -> Text("Preview unavailable. Reset or retake this scan.",color=Color.White)
            preview!=null -> Image(preview.asImageBitmap(),"Corrected scan",Modifier.fillMaxSize().padding(10.dp))
            else -> CircularProgressIndicator()
        }
        if(!crop && pending && preview!=null) LinearProgressIndicator(Modifier.align(Alignment.TopCenter).fillMaxWidth())
    }
}

@Composable
fun ScanReview(
    items:List<ScanItem>,start:Int,docSize:Int,insertAt:Int,
    onChange:(List<ScanItem>)->Unit,onRetake:(Int)->Unit,onAdd:()->Unit,
    onDone:(Int)->Unit,onCancel:()->Unit
) {
    if(items.isEmpty()) return
    var selected by remember(start){mutableIntStateOf(start)}
    val index=selected.coerceIn(items.indices)
    val item=items[index]
    val settings=item.adjust
    var tool by remember{mutableStateOf("Filters")}
    var adjustment by remember{mutableStateOf("Brightness")}
    var placement by remember{mutableIntStateOf(insertAt.coerceIn(0,docSize))}
    var choosing by remember{mutableStateOf(false)}
    var delete by remember{mutableStateOf(false)}
    val strip=rememberLazyListState()
    LaunchedEffect(index){strip.animateScrollToItem(index)}
    fun edit(next:ScanItem) = onChange(items.toMutableList().apply { set(index,next) })
    fun tune(next:Adjust) = edit(item.copy(adjust=next))
    fun move(to:Int) {
        onChange(items.toMutableList().apply { add(to,removeAt(index)) })
        selected=to
    }
    val viewer:@Composable ()->Unit={
        ScanPreview(item,tool=="Crop"){edit(item.copy(corners=it))}
    }
    val controls:@Composable ()->Unit={
        Column(Modifier.fillMaxWidth().padding(horizontal=8.dp)){
            LazyRow(state=strip,horizontalArrangement=Arrangement.spacedBy(6.dp),verticalAlignment=Alignment.CenterVertically){
                items(items.size){i->
                    FilterChip(selected=i==index,onClick={selected=i},label={Text("${i+1}  ${items[i].mode}")})
                }
            }
            when(tool){
                "Filters" -> LazyRow(horizontalArrangement=Arrangement.spacedBy(6.dp)){
                    items(scanFilters.size){i->
                        val name=scanFilters[i]
                        FilterChip(settings.filter==name,{tune(settings.copy(filter=name))},{Text(name)})
                    }
                }
                "Crop" -> Row(Modifier.horizontalScroll(rememberScrollState()),verticalAlignment=Alignment.CenterVertically){
                    Text("Drag the four corners",style=MaterialTheme.typography.bodySmall)
                    TextButton({edit(item.copy(corners=fullFrame))}){Text("Full frame")}
                    TextButton({tool="Filters"}){Text("Preview")}
                }
                "Adjust" -> {
                    Row(Modifier.horizontalScroll(rememberScrollState())){
                        listOf("Brightness","Contrast","Straighten").forEach{ name->
                            FilterChip(adjustment==name,{adjustment=name},{Text(name)})
                        }
                        TextButton({tune(Adjust())}){Text("Reset")}
                    }
                    val value=when(adjustment){
                        "Brightness"->settings.brightness
                        "Contrast"->settings.contrast
                        else->settings.angle
                    }
                    val bounds=when(adjustment){
                        "Brightness"->-100f..100f
                        "Contrast"->.25f..2.5f
                        else->-30f..30f
                    }
                    Row(verticalAlignment=Alignment.CenterVertically) {
                        Slider(value,{ v->tune(when(adjustment){
                            "Brightness"->settings.copy(brightness=v)
                            "Contrast"->settings.copy(contrast=v)
                            else->settings.copy(angle=v)
                        })},Modifier.weight(1f),valueRange=bounds)
                        Text(when(adjustment){
                            "Contrast"->"${(value*100).roundToInt()}%"
                            "Brightness"->value.roundToInt().toString()
                            else->"%.1f°".format(value)
                        },modifier=Modifier.width(58.dp))
                    }
                }
                else -> Row(Modifier.horizontalScroll(rememberScrollState())){
                    TextButton({move(index-1)},enabled=index>0){Text("Earlier")}
                    TextButton({move(index+1)},enabled=index<items.lastIndex){Text("Later")}
                    TextButton({onRetake(index)}){Text("Retake")}
                    TextButton({delete=true}){Text("Delete",color=MaterialTheme.colorScheme.error)}
                }
            }
            Row(Modifier.horizontalScroll(rememberScrollState()),verticalAlignment=Alignment.CenterVertically) {
                listOf("Crop","Filters","Adjust","Pages").forEach { name->
                    TextButton({tool=name},shape=RoundedCornerShape(12.dp),colors=ButtonDefaults.textButtonColors(
                        containerColor=if(tool==name)MaterialTheme.colorScheme.secondaryContainer else Color.Transparent
                    )){Text(name)}
                }
                IconButton({tool="Adjust";tune(settings.copy(turns=(settings.turns+1)%4))}){Icon(Icons.Default.RotateRight,"Rotate clockwise")}
            }
            if(docSize>0) TextButton({choosing=true}){
                Icon(Icons.Default.PostAdd,null)
                Text(if(placement==0)"Before first PDF page" else "After PDF page $placement")
                Icon(Icons.Default.ArrowDropDown,null)
            }
        }
    }
    Surface(Modifier.fillMaxSize()){
        Column(Modifier.systemBarsPadding()){
            Row(Modifier.fillMaxWidth().padding(horizontal=8.dp),verticalAlignment=Alignment.CenterVertically){
                IconButton(onCancel){Icon(Icons.Default.Close,"Close review")}
                Text("Review  ${index+1}/${items.size}",Modifier.weight(1f),style=MaterialTheme.typography.titleMedium)
                TextButton(onAdd){Icon(Icons.Default.Add,null);Text("Add")}
                Button({onDone(placement)}){Text("Done")}
            }
            BoxWithConstraints(Modifier.weight(1f).fillMaxWidth()){
                if(maxWidth>maxHeight || maxHeight<410.dp){
                    Row {
                        Box(Modifier.weight(1f)){viewer()}
                        Box(Modifier.width((this@BoxWithConstraints.maxWidth*.46f).coerceAtMost(400.dp)).verticalScroll(rememberScrollState())){controls()}
                    }
                }else{
                    Column {
                        Box(Modifier.weight(1f)){viewer()}
                        controls()
                    }
                }
            }
        }
    }
    if(choosing) AlertDialog(onDismissRequest={choosing=false},title={Text("Insert scans")},text={
        androidx.compose.foundation.lazy.LazyColumn(state=rememberLazyListState(placement)){
            items(docSize+1){i->
                TextButton({placement=i;choosing=false},Modifier.fillMaxWidth()){
                    Text(if(i==0)"Before first page" else "After page $i")
                    if(i==placement) Icon(Icons.Default.Check,"Selected")
                }
            }
        }
    },confirmButton={TextButton({choosing=false}){Text("Cancel")}})
    if(delete) AlertDialog(onDismissRequest={delete=false},title={Text("Delete scan ${index+1}?")},confirmButton={
        TextButton({
            delete=false
            val next=items.toMutableList().apply{removeAt(index)}
            selected=index.coerceAtMost(next.lastIndex)
            onChange(next)
            if(next.isEmpty()) onAdd()
        }){Text("Delete")}
    },dismissButton={TextButton({delete=false}){Text("Keep")}})
}
