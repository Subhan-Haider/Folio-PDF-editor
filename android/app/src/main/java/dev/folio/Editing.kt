package dev.folio

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas as NativeCanvas
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.*
import androidx.compose.foundation.gestures.*
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import java.io.File
import java.time.LocalDate
import kotlinx.coroutines.*
import kotlin.math.*

// Center is page-relative. Width uses the shorter edge to survive quarter turns.
data class Mark(
    val kind:String, val x:Float=.5f, val y:Float=.5f,
    val w:Float=.32f, val ratio:Float=4f, val angle:Float=0f,
    val color:Int=0xff153154.toInt(), val opacity:Float=1f,
    val text:String="", val image:Bitmap?=null, val font:Int=0
)

fun rotateMarks(marks:List<Mark>) = marks.map { it.copy(x=1-it.y,y=it.x,angle=it.angle+90) }

fun paint(canvas:NativeCanvas,mark:Mark) =
    drawMark(canvas,mark,canvas.width.toFloat(),canvas.height.toFloat())

private fun drawMark(c:NativeCanvas,m:Mark,width:Float,height:Float,selected:Boolean=false){
    val a=m.w*min(width,height)/2
    val b=a/m.ratio
    val pen=Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG).apply{
        color=m.color
        alpha=(255*m.opacity).roundToInt()
        strokeWidth=max(1f,a*.024f)
    }
    c.save()
    c.translate(width*m.x,height*m.y)
    c.rotate(m.angle)
    val box=RectF(-a,-b,a,b)
    when(m.kind){
        "Box","Oval" -> {
            pen.style=Paint.Style.STROKE
            if(m.kind=="Box") c.drawRect(box,pen) else c.drawOval(box,pen)
        }
        "Highlight" -> c.drawRect(box,pen)
        "Arrow","Line" -> {
            c.drawLine(-a,0f,a,0f,pen)
            if(m.kind=="Arrow") for(i in listOf(-1,1)) c.drawLine(a,0f,.79f*a,i*b,pen)
        }
        "Image" -> m.image?.let { c.drawBitmap(it,null,box,pen) }
        else -> {
            pen.typeface=when(m.font){
                1 -> Typeface.create("cursive",Typeface.NORMAL)
                2 -> Typeface.DEFAULT_BOLD
                3 -> Typeface.SERIF
                else -> Typeface.DEFAULT
            }
            pen.textAlign=Paint.Align.CENTER
            pen.textSize=100f
            pen.textSize*=min(2*a/max(1f,pen.measureText(m.text)),2*b/(pen.descent()-pen.ascent()))
            c.drawText(m.text,0f,-(pen.descent()+pen.ascent())/2,pen)
        }
    }
    if(selected){
        pen.color=0xff007f83.toInt()
        pen.style=Paint.Style.STROKE
        pen.strokeWidth=2f
        c.drawRect(box,pen)
        pen.style=Paint.Style.FILL
        c.drawCircle(a,b,12f,pen)
    }
    c.restore()
}

private fun Mark.local(pos:Offset,width:Float,height:Float):Offset{
    val v=pos-Offset(x*width,y*height)
    val r=angle*PI.toFloat()/180
    return Offset(v.x*cos(r)+v.y*sin(r),v.y*cos(r)-v.x*sin(r))
}

@Composable
fun Editing(page:Page,base:Bitmap,change:(Page)->Unit){
    val context=LocalContext.current
    val scope=rememberCoroutineScope()
    val saved=File(context.noBackupFilesDir,"signature.png")
    var reusable by remember { mutableStateOf(saved.exists()) }
    var selection by remember(page.file,page.index){ mutableIntStateOf(-1) }
    var draft by remember(page){ mutableStateOf<Mark?>(null) }
    var zoom by remember(base){ mutableFloatStateOf(1f) }
    var pan by remember(base){ mutableStateOf(Offset.Zero) }
    var dialog by remember{ mutableStateOf("") }
    var value by remember{ mutableStateOf("") }
    val selected=page.marks.getOrNull(selection)
    fun add(m:Mark){
        selection=page.marks.size
        change(page.copy(marks=page.marks+m))
    }
    fun replace(m:Mark){
        if(selection in page.marks.indices) change(page.copy(marks=page.marks.toMutableList().apply { set(selection,m) }))
    }
    fun image(b:Bitmap){
        val ratio=b.width.toFloat()/b.height
        add(Mark("Image",image=b,ratio=ratio,w=.45f*min(1f,ratio)))
    }
    fun error()=Toast.makeText(context,"Unable to read or save image",Toast.LENGTH_SHORT).show()
    val picker=rememberLauncherForActivityResult(ActivityResultContracts.GetContent()){ uri ->
        if(uri!=null) scope.launch {
            runCatching { withContext(Dispatchers.IO){
                val options=BitmapFactory.Options().apply { inJustDecodeBounds=true }
                fun read()=context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it,null,options) }
                read()
                require(options.outWidth>0 && options.outHeight>0)
                options.inJustDecodeBounds=false
                while(max(options.outWidth,options.outHeight)/options.inSampleSize.coerceAtLeast(1)>2048)
                    options.inSampleSize=options.inSampleSize.coerceAtLeast(1)*2
                requireNotNull(read())
            } }.onSuccess{ image(it) }.onFailure{ error() }
        }
    }
    Column(Modifier.fillMaxSize()){
        Box(Modifier.fillMaxWidth().weight(1f).graphicsLayer { clip=true },contentAlignment=Alignment.Center){
            val bitmap=remember(base){base.asImageBitmap()}
            Canvas(Modifier.aspectRatio(base.width.toFloat()/base.height)
                .graphicsLayer { scaleX=zoom; scaleY=zoom; translationX=pan.x; translationY=pan.y; clip=true }
                .pointerInput(page,base){
                    awaitEachGesture {
                        val first=awaitFirstDown()
                        val width=size.width.toFloat()
                        val height=size.height.toFloat()
                        val edge=min(width,height)
                        val slop=18.dp.toPx()/zoom
                        selection=page.marks.indexOfLast { m ->
                            val p=m.local(first.position,width,height)
                            val a=m.w*edge/2
                            abs(p.x)<=a+slop && abs(p.y)<=a/m.ratio+slop
                        }
                        val initial=page.marks.getOrNull(selection)
                        val resize=initial?.let {
                            val a=it.w*edge/2
                            (it.local(first.position,width,height)-Offset(a,a/it.ratio)).getDistance()<slop
                        }==true
                        draft=initial
                        do {
                            val event=awaitPointerEvent()
                            val delta=event.calculatePan()
                            val scale=event.calculateZoom()
                            val m=draft
                            if(m!=null){
                                val p=m.local(event.changes.first().position,width,height)
                                val w=if(resize) 2*p.getDistance()/edge/sqrt(1+1/(m.ratio*m.ratio)) else m.w*scale
                                draft=m.copy(w=w.coerceIn(.03f,1.5f),
                                    x=if(resize)m.x else (m.x+delta.x/width).coerceIn(0f,1f),
                                    y=if(resize)m.y else (m.y+delta.y/height).coerceIn(0f,1f),
                                    angle=m.angle+event.calculateRotation())
                            }else{
                                zoom=(zoom*scale).coerceIn(1f,6f)
                                val next=pan+delta*zoom
                                val limit=(zoom-1)/2
                                pan=Offset(next.x.coerceIn(-width*limit,width*limit),next.y.coerceIn(-height*limit,height*limit))
                            }
                            event.changes.forEach{it.consume()}
                        }while(event.changes.any{it.pressed})
                        draft?.let { if(it!=initial) replace(it) }
                        draft=null
                    }
                }){
                drawImage(bitmap,dstSize=androidx.compose.ui.unit.IntSize(size.width.roundToInt(),size.height.roundToInt()))
                page.marks.forEachIndexed { i,m ->
                    drawMark(drawContext.canvas.nativeCanvas,if(i==selection) draft?:m else m,size.width,size.height,i==selection)
                }
            }
        }
        Row(Modifier.horizontalScroll(rememberScrollState())){
            if(selected!=null){
                val m=selected
                TextButton({selection=-1}){ Text("Done") }
                if(m.kind=="Text"){
                    TextButton({value=m.text; dialog="Edit"}){ Text("Edit") }
                    TextButton({replace(m.copy(font=(m.font+1)%4))}){Text("Font")}
                }
                TextButton({replace(m.copy(angle=m.angle+15))}){Text("Rotate 15°")}
                TextButton({replace(m.copy(opacity=if(m.opacity<=.26f)1f else m.opacity-.25f))}){Text("Opacity "+(100*m.opacity).roundToInt()+"%")}
                if(m.image==null) listOf(0xff142435,0xff195ed0,0xffd83644,0xffffca27,0xffffffff).forEach { color ->
                    TextButton({replace(m.copy(color=color.toInt()))}){Text("●",color=Color(color.toInt()))}
                }
                TextButton({add(m.copy(y=(m.y+.06f).coerceAtMost(.95f)))}){Text("Duplicate")}
                TextButton({
                    change(page.copy(marks=page.marks.filterIndexed { i,_ -> i!=selection }))
                    selection=-1
                }){Text("Delete")}
            }else{
                TextButton({dialog="Sign"}){Text("Sign")}
                TextButton({value="";dialog="Text"}){Text("Text")}
                TextButton({picker.launch("image/*")}){Text("Image")}
                TextButton({add(Mark("Highlight",ratio=7f,color=0xffffdf00.toInt(),opacity=.5f))}){Text("Highlight")}
                listOf("Box","Oval","Arrow","Line").forEach { kind ->
                    TextButton({add(Mark(kind,ratio=if(kind=="Arrow"||kind=="Line")10f else 2f))}){Text(kind)}
                }
                TextButton({add(Mark("Text",text=LocalDate.now().toString()))}){Text("Date")}
                TextButton({zoom=1f;pan=Offset.Zero}){Text("Fit")}
            }
        }
    }
    if(dialog=="Sign"){
        var strokes by remember { mutableStateOf(listOf<List<Offset>>()) }
        var save by remember { mutableStateOf(false) }
        AlertDialog(onDismissRequest={dialog=""},title={Text("Signature")},text={
            Column{
                Canvas(Modifier.fillMaxWidth().aspectRatio(3f).background(Color.White).pointerInput(Unit){
                    awaitEachGesture {
                        val first=awaitFirstDown()
                        strokes=strokes+listOf(listOf(first.position/size.width.toFloat()))
                        do {
                            val event=awaitPointerEvent()
                            val point=event.changes.first()
                            strokes=strokes.dropLast(1)+listOf(strokes.last()+(point.position/size.width.toFloat()))
                            point.consume()
                        }while(event.changes.any{it.pressed})
                    }
                }){ ink(drawContext.canvas.nativeCanvas,strokes,size.width) }
                Row(verticalAlignment=Alignment.CenterVertically){
                    Checkbox(save,{save=it})
                    Text("Save on device")
                }
                Row(Modifier.horizontalScroll(rememberScrollState())){
                    TextButton({strokes=emptyList()}){Text("Clear")}
                    TextButton({dialog="Type";value=""}){Text("Type")}
                    TextButton({dialog="";picker.launch("image/*")}){Text("Image")}
                    if(reusable){
                        TextButton({
                            BitmapFactory.decodeFile(saved.path)?.let{image(it)}?:error()
                            dialog=""
                        }){Text("Reuse")}
                        TextButton({if(saved.delete()) reusable=false}){Text("Forget")}
                    }
                }
            }
        },confirmButton={
            Button(onClick={
                val b=Bitmap.createBitmap(1200,400,Bitmap.Config.ARGB_8888)
                ink(NativeCanvas(b),strokes,1200f)
                if(save) scope.launch {
                    runCatching { withContext(Dispatchers.IO){
                        saved.outputStream().use { check(b.compress(Bitmap.CompressFormat.PNG,100,it)) }
                    } }.onSuccess{reusable=true}.onFailure{error()}
                }
                image(b)
                dialog=""
            },enabled=strokes.isNotEmpty()){Text("Insert")}
        },dismissButton={TextButton({dialog=""}){Text("Cancel")}})
    }else if(dialog!=""){
        AlertDialog(onDismissRequest={dialog=""},title={Text(dialog)},text={
            OutlinedTextField(value,{value=it},singleLine=true)
        },confirmButton={
            Button(onClick={
                if(dialog=="Edit" && selected!=null) replace(selected.copy(text=value))
                else add(Mark("Text",text=value,font=if(dialog=="Type")1 else 0))
                dialog=""
            },enabled=value.isNotBlank()){Text("Apply")}
        })
    }
}

private fun ink(c:NativeCanvas,strokes:List<List<Offset>>,width:Float){
    val pen=Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color=0xff142435.toInt()
        strokeWidth=width/160
        strokeCap=Paint.Cap.ROUND
    }
    strokes.forEach{ points ->
        points.zipWithNext { a,b -> c.drawLine(a.x*width,a.y*width,b.x*width,b.y*width,pen) }
        points.firstOrNull()?.let { c.drawPoint(it.x*width,it.y*width,pen) }
    }
}

