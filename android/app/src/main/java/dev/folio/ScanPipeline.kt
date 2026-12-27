package dev.folio

import android.graphics.*
import androidx.compose.ui.geometry.Offset
import androidx.exifinterface.media.ExifInterface
import java.io.File

val scanModes = listOf("Document","ID Card","Book","Receipt","Whiteboard","Photo","Batch","QR / Barcode")
val scanFilters = listOf("Original","Auto Enhance","Black and White","Grayscale","High Contrast","Sharpen","Noise Reduction","Shadow Reduction","Background Whitening")
data class Detection(val corners:List<Offset>,val focused:Boolean,val lit:Boolean)
data class Adjust(val filter:String="Original",val brightness:Float=0f,val contrast:Float=1f,val angle:Float=0f,val turns:Int=0)
data class ScanItem(val file:File,val mode:String,val corners:List<Offset>,val adjust:Adjust=Adjust())
val fullFrame = listOf(Offset.Zero,Offset(1f,0f),Offset(1f,1f),Offset(0f,1f))

fun loadScan(file:File,maxEdge:Int):Bitmap {
    val options = BitmapFactory.Options().apply { inJustDecodeBounds=true }
    BitmapFactory.decodeFile(file.path, options)
    val edge=maxOf(options.outWidth,options.outHeight)
    require(edge>0){"Cannot decode this image"}
    options.inJustDecodeBounds=false
    options.inSampleSize=Integer.highestOneBit((edge/maxEdge).coerceAtLeast(1))
    val original=requireNotNull(BitmapFactory.decodeFile(file.path,options)){"Unreadable capture"}
    val exif=runCatching { ExifInterface(file) }.getOrNull()
    val ratio=minOf(1f,maxEdge.toFloat()/maxOf(original.width,original.height))
    val matrix=Matrix().apply {
        setScale(if(exif?.isFlipped==true) -ratio else ratio,ratio)
        postRotate(exif?.rotationDegrees?.toFloat()?:0f)
    }
    return Bitmap.createBitmap(original,0,0,original.width,original.height,matrix,true).also {
        if(it!==original) original.recycle()
    }
}

fun inspectScan(file:File,mode:String):List<ScanItem>{
    val b=loadScan(file,1100)
    try {
        val quad=detect(b).corners.ifEmpty{fullFrame}
        val filter=when(mode){
            "Receipt"->"Auto Enhance"
            "Whiteboard"->"Background Whitening"
            else->"Original"
        }
        val page=ScanItem(file,mode,quad,Adjust(filter))
        if(mode!="Book") return listOf(page)
        val flat=processScan(b,quad,Adjust())
        val t=try{gutter(flat).coerceIn(.3f,.7f)}finally{flat.recycle()}
        val top=quad[0]+(quad[1]-quad[0])*t
        val bottom=quad[3]+(quad[2]-quad[3])*t
        return listOf(page.copy(corners=listOf(quad[0],top,bottom,quad[3])),
            page.copy(corners=listOf(top,quad[1],quad[2],bottom)))
    }finally{ b.recycle() }
}

private fun corrected(item:ScanItem,edge:Int):Bitmap {
    val raw=loadScan(item.file,edge)
    return try { processScan(raw,item.corners,item.adjust) } finally {raw.recycle()}
}

private fun cardSheet(pair:List<ScanItem>):Bitmap {
    val sheet=Bitmap.createBitmap(1654,2339,Bitmap.Config.ARGB_8888)
    val canvas=Canvas(sheet)
    canvas.drawColor(Color.WHITE)
    pair.forEachIndexed { i,item ->
        val card=corrected(item,1600)
        val scale=minOf(1260f/card.width,950f/card.height)
        val x=(sheet.width-card.width*scale)/2
        val y=(sheet.height/2f-card.height*scale)/2+i*sheet.height/2f
        canvas.drawBitmap(card,null,RectF(x,y,x+card.width*scale,y+card.height*scale),Paint(Paint.FILTER_BITMAP_FLAG))
        card.recycle()
    }
    return sheet
}

// Only complete JPEGs enter the library. Never overwrite an imported original.
fun saveScans(items:List<ScanItem>,folder:File):List<Page>{
    val files=mutableListOf<File>()
    try {
        var i=0
        while(i<items.size){
            val item=items[i++]
            val bitmap=if(item.mode=="ID Card" && items.getOrNull(i)?.mode=="ID Card")
                cardSheet(listOf(item,items[i++])) else corrected(item,if(Runtime.getRuntime().maxMemory()<250_000_000) 2000 else 3000)
            try {
                val f=File.createTempFile("Scan-", ".jpg",folder)
                files.add(f)
                f.outputStream().use{check(bitmap.compress(Bitmap.CompressFormat.JPEG,95,it)){"Could not save the scan"}}
            }finally{bitmap.recycle()}
        }
        return files.map{Page(it)}
    }catch(e:Throwable){
        files.forEach{it.delete()}
        throw e
    }
}
