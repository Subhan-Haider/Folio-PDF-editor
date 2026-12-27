package dev.folio

import android.graphics.Bitmap
import androidx.compose.ui.geometry.Offset
import org.opencv.android.OpenCVLoader
import org.opencv.android.Utils
import org.opencv.core.*
import org.opencv.imgproc.Imgproc
import java.io.Closeable
import kotlin.math.*

private val loaded by lazy { OpenCVLoader.initLocal() }
private class Mats:Closeable {
    init { check(loaded) { "OpenCV unavailable" } }
    private val owned=mutableListOf<Mat>()
    fun <T:Mat> own(v:T):T { owned.add(v); return v }
    fun mat()=own(Mat())
    override fun close()=owned.asReversed().forEach { it.release() }
    fun gray(b:Bitmap):Mat {
        val s=min(1.0,800.0/max(b.width,b.height))
        val small=if(s==1.0)b else Bitmap.createScaledBitmap(b,max(1,(b.width*s).roundToInt()),max(1,(b.height*s).roundToInt()),true)
        val rgba=mat()
        try { Utils.bitmapToMat(small,rgba) } finally { if(small!==b)small.recycle() }
        return mat().also{Imgproc.cvtColor(rgba,it,Imgproc.COLOR_RGBA2GRAY)}
    }
}

fun detect(bitmap:Bitmap):Detection=Mats().use { m ->
    val gray=m.gray(bitmap)
    val w=gray.cols()
    val h=gray.rows()
    val lap=m.mat()
    Imgproc.Laplacian(gray,lap,CvType.CV_16S)
    val mean=m.own(MatOfDouble())
    val deviation=m.own(MatOfDouble())
    Core.meanStdDev(lap,mean,deviation)
    val focused=deviation.toArray().first()>8.0
    val lit=Core.mean(gray).`val`[0] in 45.0..248.0
    val blur=m.mat()
    Imgproc.GaussianBlur(gray,blur,Size(5.0,5.0),1.0)
    val mask=m.mat()
    val hierarchy=m.mat()
    val kernel=m.own(Imgproc.getStructuringElement(Imgproc.MORPH_RECT,Size(5.0,5.0)))
    var best=emptyList<Offset>()
    var bestArea=w*h*.055
    val curve=m.own(MatOfPoint2f())
    val approx=m.own(MatOfPoint2f())
    val poly=m.own(MatOfPoint())
    // Use edges on pale backgrounds and Otsu segmentation for broken boundaries.
    for(pass in 0..1) {
        if(pass==0) Imgproc.Canny(blur,mask,16.0,44.0)
        else Imgproc.threshold(blur,mask,0.0,255.0,Imgproc.THRESH_OTSU)
        Imgproc.morphologyEx(mask,mask,Imgproc.MORPH_CLOSE,kernel)
        val contours=mutableListOf<MatOfPoint>()
        try {
            Imgproc.findContours(mask,contours,hierarchy,Imgproc.RETR_LIST,Imgproc.CHAIN_APPROX_SIMPLE)
            for(contour in contours) {
                val area=Imgproc.contourArea(contour)
                if(area<=bestArea || area>w*h*.97) continue
                contour.convertTo(curve,CvType.CV_32F)
                Imgproc.approxPolyDP(curve,approx,.024*Imgproc.arcLength(curve,true),true)
                if(approx.total()!=4L)continue
                approx.convertTo(poly,CvType.CV_32S)
                if(!Imgproc.isContourConvex(poly))continue
                val pts=approx.toArray()
                if(pts.any{it.x<2 || it.y<2 || it.x>=w-2 || it.y>=h-2})continue
                if(pts.indices.any { i ->
                    val a=pts[(i+3)%4]; val b=pts[i]; val c=pts[(i+1)%4]
                    val ux=a.x-b.x; val uy=a.y-b.y; val vx=c.x-b.x; val vy=c.y-b.y
                    hypot(ux,uy)<min(w,h)*.06 || abs(ux*vx+uy*vy)>.82*hypot(ux,uy)*hypot(vx,vy)
                })continue
                val cx=pts.sumOf{it.x}/4
                val cy=pts.sumOf{it.y}/4
                val sorted=pts.sortedBy{atan2(it.y-cy,it.x-cx)}
                val start=sorted.indices.minBy{ sorted[it].x+sorted[it].y }
                best=List(4){i->
                    val p=sorted[(start+i)%4]
                    Offset(p.x.toFloat()/(w-1),p.y.toFloat()/(h-1))
                }
                bestArea=area
            }
        } finally { contours.forEach{it.release()} }
    }
    Detection(best,focused,lit)
}

fun gutter(bitmap:Bitmap):Float=Mats().use { m ->
    val gray=m.gray(bitmap)
    val profile=m.mat()
    Core.reduce(gray,profile,0,Core.REDUCE_AVG,CvType.CV_32F)
    Imgproc.GaussianBlur(profile,profile,Size(0.0,0.0),max(1.0,gray.cols()/100.0))
    val values=FloatArray(gray.cols())
    profile.get(0,0,values)
    val span=(values.size*.36f).toInt()..(values.size*.64f).toInt()
    val x=span.minBy{values[it]+abs(it.toFloat()/values.size-.5f)*90f}
    if(span.map{values[it]}.average()-values[x]<7) .5f else x.toFloat()/values.size
}

private fun enhance(image:Mat, filter:String) {
    Mats().use { m ->
        val temp=m.mat()
        when(filter) {
            "Black and White","Grayscale","Shadow Reduction","Background Whitening" -> {
                Imgproc.cvtColor(image,image,Imgproc.COLOR_RGB2GRAY)
                if(filter=="Black and White") {
                    val block=(min(image.cols(),image.rows())/30).coerceIn(15,101) or 1
                    Imgproc.adaptiveThreshold(image,image,255.0,Imgproc.ADAPTIVE_THRESH_GAUSSIAN_C,Imgproc.THRESH_BINARY,block,10.0)
                } else if(filter!="Grayscale") {
                    // Estimate illumination at a much lower spatial frequency than text.
                    val scale=128.0/max(image.cols(),image.rows())
                    Imgproc.resize(image,temp,Size(max(1.0,image.cols()*scale),max(1.0,image.rows()*scale)),0.0,0.0,Imgproc.INTER_AREA)
                    val kernel=m.own(Imgproc.getStructuringElement(Imgproc.MORPH_RECT,Size(5.0,5.0)))
                    Imgproc.morphologyEx(temp,temp,Imgproc.MORPH_CLOSE,kernel)
                    Imgproc.GaussianBlur(temp,temp,Size(9.0,9.0),2.0)
                    Imgproc.resize(temp,temp,image.size())
                    Core.divide(image,temp,image,248.0)
                    if(filter=="Background Whitening")image.convertTo(image,-1,1.45,-80.0)
                }
            }
            "Auto Enhance","Sharpen" -> {
                Imgproc.GaussianBlur(image,temp,Size(5.0,5.0),1.3)
                if(filter=="Sharpen") Core.addWeighted(image,1.9,temp,-.9,0.0,image)
                else Core.addWeighted(image,1.65,temp,-.5,-12.0,image)
            }
            "High Contrast" -> image.convertTo(image,-1,1.65,-82.0)
            "Noise Reduction" -> Imgproc.medianBlur(image,image,3)
        }
    }
}

fun processScan(bitmap:Bitmap,corners:List<Offset>,adjust:Adjust):Bitmap=Mats().use { m ->
    val w=bitmap.width-1.0
    val h=bitmap.height-1.0
    val pts=if(corners.isEmpty()) listOf(Point(),Point(w,0.0),Point(w,h),Point(0.0,h))
        else corners.map{Point(it.x.coerceIn(0f,1f)*w,it.y.coerceIn(0f,1f)*h)}
    require(pts.size==4 && pts.indices.all { i ->
        val a=pts[i]; val b=pts[(i+1)%4]; val c=pts[(i+2)%4]
        (b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x)>1.0
    }){"Separate the crop handles and keep them in clockwise order"}
    fun edge(i:Int)=hypot(pts[i].x-pts[(i+1)%4].x,pts[i].y-pts[(i+1)%4].y)
    val width=max(edge(0),edge(2))+1
    val height=max(edge(1),edge(3))+1
    val scale=min(1.0,sqrt(12000000.0/(width*height)))
    val x=max(1,(width*scale).roundToInt()-1).toDouble()
    val y=max(1,(height*scale).roundToInt()-1).toDouble()
    val src=m.own(MatOfPoint2f(*pts.toTypedArray()))
    val dst=m.own(MatOfPoint2f(Point(),Point(x,0.0),Point(x,y),Point(0.0,y)))
    val transform=m.own(Imgproc.getPerspectiveTransform(src,dst))
    val input=m.mat()
    Utils.bitmapToMat(bitmap,input)
    val image=m.mat()
    Imgproc.warpPerspective(input,image,transform,Size(x+1,y+1),Imgproc.INTER_LINEAR,Core.BORDER_REPLICATE)
    input.release()
    Imgproc.cvtColor(image,image,Imgproc.COLOR_RGBA2RGB)
    enhance(image,adjust.filter)
    val contrast=adjust.contrast.toDouble()
    image.convertTo(image,-1,contrast,adjust.brightness+127.5*(1-contrast))
    if(adjust.angle!=0f) {
        val rotation=m.own(Imgproc.getRotationMatrix2D(Point(x/2,y/2),-adjust.angle.toDouble(),1.0))
        Imgproc.warpAffine(image,image,rotation,image.size(),Imgproc.INTER_LINEAR,Core.BORDER_CONSTANT,Scalar.all(255.0))
    }
    when(Math.floorMod(adjust.turns,4)) {
        1 -> Core.rotate(image,image,Core.ROTATE_90_CLOCKWISE)
        2 -> Core.rotate(image,image,Core.ROTATE_180)
        3 -> Core.rotate(image,image,Core.ROTATE_90_COUNTERCLOCKWISE)
        else -> Unit
    }
    Bitmap.createBitmap(image.cols(),image.rows(),Bitmap.Config.ARGB_8888).also { Utils.matToBitmap(image,it) }
}
