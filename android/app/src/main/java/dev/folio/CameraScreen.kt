package dev.folio

import android.Manifest
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Matrix
import android.os.SystemClock
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.*
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.*
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import java.io.File
import java.util.concurrent.Executors

private val mint = Color(0xff73f5ca)

// Anchor to the first rectangle so slow continuous drift also resets the timer.
internal class CaptureGate {
    private var anchor = emptyList<Offset>()
    private var since = 0L
    private var last = 0L
    private var captured = emptyList<Offset>()
    private var movedAt = 0L
    fun taken(points:List<Offset>){
        captured=points
        anchor=emptyList()
        movedAt=0
    }
    fun progress(d:Detection, now:Long):Float {
        val points=d.corners
        fun changed(ref:List<Offset>, threshold:Float) =
            points.size!=4 || ref.size!=4 || points.indices.any{ (points[it]-ref[it]).getDistance()>threshold }
        if(captured.size==4){
            if(!changed(captured,.065f)) movedAt=0L
            else if(movedAt==0L) movedAt=now
            else if(now-movedAt>=350L) captured=emptyList()
            if(captured.isNotEmpty()) return -1f
        }
        if(!d.lit || !d.focused || points.size!=4){
            anchor=emptyList()
            return 0f
        }
        if(now-last>550 || changed(anchor,.022f)){
            anchor=points
            since=now
        }
        last=now
        return ((now-since)/1400f).coerceIn(0f,1f)
    }
}

// The shared UseCaseGroup viewport maps cropRect to the full PreviewView.
private fun analyzeFrame(frame:ImageProxy):Detection {
    val bounds=frame.cropRect
    val src=frame.toBitmap()
    val upright=Bitmap.createBitmap(src,bounds.left,bounds.top,bounds.width(),bounds.height(),
        Matrix().apply{postRotate(frame.imageInfo.rotationDegrees.toFloat())},false)
    return try{detect(upright)}finally{
        if(upright!==src) upright.recycle()
        src.recycle()
    }
}

@Composable
fun CameraScreen(mode:String,onMode:(String)->Unit,count:Int,busy:Boolean,onCapture:(File)->Unit,
                 onGallery:()->Unit,onDone:()->Unit,onCancel:()->Unit){
    val context=LocalContext.current
    val owner=LocalLifecycleOwner.current
    val main=remember(context){ContextCompat.getMainExecutor(context)}
    val permission=Manifest.permission.CAMERA
    fun allowed()=ContextCompat.checkSelfPermission(context,permission)==PackageManager.PERMISSION_GRANTED
    var granted by remember{mutableStateOf(allowed())}
    val request=rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()){granted=it}
    LaunchedEffect(Unit){ if(!granted) request.launch(permission) }
    DisposableEffect(owner){
        val observer=androidx.lifecycle.LifecycleEventObserver { _, event ->
            if(event==androidx.lifecycle.Lifecycle.Event.ON_RESUME) granted=allowed()
        }
        owner.lifecycle.addObserver(observer)
        onDispose{owner.lifecycle.removeObserver(observer)}
    }
    val view=remember(context){ PreviewView(context).apply{
        implementationMode=PreviewView.ImplementationMode.COMPATIBLE
        scaleType=PreviewView.ScaleType.FILL_CENTER
    }}
    var size by remember{mutableStateOf(IntSize.Zero)}
    var camera by remember{mutableStateOf<Camera?>(null)}
    var capture by remember{mutableStateOf<ImageCapture?>(null)}
    var torch by remember{mutableStateOf(false)}
    var auto by remember{mutableStateOf(false)}
    var shooting by remember{mutableStateOf(false)}
    var error by remember{mutableStateOf("")}
    var detection by remember{mutableStateOf(Detection(emptyList(),false,false))}
    var progress by remember{mutableFloatStateOf(0f)}
    val gate=remember(mode,auto,size){CaptureGate()}
    val deliver by rememberUpdatedState(onCapture)
    val locked=busy||shooting
    val enabled=auto && mode!="QR / Barcode"
    var active by remember{mutableStateOf(true)}
    DisposableEffect(Unit){onDispose{active=false}}

    fun shoot(){
        val useCase=capture?:return
        if(shooting||busy) return
        shooting=true
        error=""
        gate.taken(detection.corners)
        progress=0f
        try{
            val file=File.createTempFile("camera-", ".jpg", File(context.cacheDir,"captures").apply{mkdirs()})
            useCase.takePicture(ImageCapture.OutputFileOptions.Builder(file).build(),main,
                object:ImageCapture.OnImageSavedCallback{
                    override fun onImageSaved(output:ImageCapture.OutputFileResults){
                        shooting=false
                        if(active) deliver(file) else file.delete()
                    }
                    override fun onError(exception:ImageCaptureException){
                        shooting=false
                        file.delete()
                        error="Capture failed. Tap the shutter to retry."
                    }
                })
        }catch(e:Exception){
            shooting=false
            error="Could not capture. Check available storage."
        }
    }
    val update by rememberUpdatedState<(Detection)->Unit>{ result->
        detection=result
        progress=if(enabled&&!busy&&!shooting) gate.progress(result,SystemClock.elapsedRealtime()) else 0f
        if(progress>=1f && owner.lifecycle.currentState.isAtLeast(androidx.lifecycle.Lifecycle.State.RESUMED)) shoot()
    }
    DisposableEffect(granted,size,owner){
        var bound:ProcessCameraProvider?=null
        var stopped=false
        val executor=Executors.newSingleThreadExecutor()
        val preview=Preview.Builder().build()
        val analysis=ImageAnalysis.Builder().setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST).build()
        val photo=ImageCapture.Builder().setCaptureMode(ImageCapture.CAPTURE_MODE_MAXIMIZE_QUALITY).build()
        if(granted&&size!=IntSize.Zero){
            val future=ProcessCameraProvider.getInstance(context)
            future.addListener({
                if(!stopped) try{
                    val provider=future.get()
                    val viewport=requireNotNull(view.viewPort)
                    val rotation=view.display.rotation
                    preview.targetRotation=rotation
                    photo.targetRotation=rotation
                    analysis.targetRotation=rotation
                    preview.setSurfaceProvider(view.surfaceProvider)
                    var next=0L
                    analysis.setAnalyzer(executor){frame->
                        try{
                            val now=SystemClock.elapsedRealtime()
                            if(now>=next){
                                next=now+110
                                val result=analyzeFrame(frame)
                                main.execute{if(!stopped)update(result)}
                            }
                        } catch(e:Exception){
                            main.execute{if(!stopped)error="Detection unavailable. Use manual capture."}
                        }finally{frame.close()}
                    }
                    val group=UseCaseGroup.Builder().setViewPort(viewport).addUseCase(preview)
                        .addUseCase(analysis).addUseCase(photo).build()
                    bound=provider
                    camera=provider.bindToLifecycle(owner,CameraSelector.DEFAULT_BACK_CAMERA,group)
                    capture=photo
                    error=""
                }catch(e:Exception){
                    error="Rear camera unavailable. Import a photo instead."
                }
            },main)
        }
        onDispose{
            stopped=true
            analysis.clearAnalyzer()
            bound?.unbind(preview,analysis,photo)
            executor.shutdown()
            camera=null
            capture=null
            torch=false
        }
    }
    MaterialTheme(colorScheme=darkColorScheme(primary=mint,surface=Color(0xff101918))){
        Column(Modifier.fillMaxSize().background(Color(0xff101918)).systemBarsPadding(),horizontalAlignment=Alignment.CenterHorizontally){
            Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically){
                IconButton(onCancel,enabled=!locked){Icon(Icons.Default.Close,"Exit camera",tint=Color.White)}
                IconButton({
                    torch=!torch
                    camera?.cameraControl?.enableTorch(torch)
                },enabled=camera?.cameraInfo?.hasFlashUnit()==true&&!locked){
                    Icon(if(torch)Icons.Default.FlashOn else Icons.Default.FlashOff,"Torch",tint=if(torch) mint else LocalContentColor.current)
                }
                TextButton({auto=!auto},enabled=mode!="QR / Barcode"&&!locked){Text(if(enabled)"Auto • On" else "Manual")}
                Spacer(Modifier.weight(1f))
                TextButton(onDone,enabled=count>0&&!locked){Text("Done ($count)")}
            }
            BoxWithConstraints(Modifier.fillMaxWidth().weight(1f),contentAlignment=Alignment.Center){
                if(granted){
                    Box(Modifier.aspectRatio(if(maxWidth>maxHeight)4f/3 else 3f/4)){
                        AndroidView({view},Modifier.fillMaxSize().onSizeChanged{size=it})
                        Canvas(Modifier.fillMaxSize().pointerInput(camera){
                            detectTapGestures{tap->
                                val point=view.meteringPointFactory.createPoint(tap.x,tap.y)
                                camera?.cameraControl?.startFocusAndMetering(FocusMeteringAction.Builder(point).build())
                            }
                        }){
                            if(mode!="QR / Barcode" && detection.corners.size==4){
                                val outline=Path()
                                detection.corners.forEachIndexed{i,p->
                                    val x=p.x*this.size.width
                                    val y=p.y*this.size.height
                                    if(i==0)outline.moveTo(x,y) else outline.lineTo(x,y)
                                }
                                outline.close()
                                drawPath(outline,mint.copy(alpha=.12f))
                                drawPath(outline,mint,style=Stroke(2.dp.toPx()))
                            }
                        }
                    }
                    val hint=when{
                        locked->"Saving…"
                        error.isNotBlank()->error
                        mode=="QR / Barcode"->"Center code and tap the shutter"
                        progress<0 && enabled->"Move the page to scan another"
                        detection.corners.isEmpty()->"Fit all four corners in view"
                        !detection.lit->"Adjust lighting"
                        !detection.focused->"Tap to focus"
                        enabled->"Hold steady • ${(progress*100).toInt()}%"
                        mode=="ID Card"->"Scan front, then back"
                        mode=="Book"->"Keep both pages in frame"
                        else->"Ready to capture"
                    }
                    Text(hint,Modifier.align(Alignment.BottomCenter).padding(6.dp)
                        .background(Color.Black.copy(alpha=.76f),CircleShape).padding(horizontal=14.dp,vertical=5.dp),
                        color=Color.White,style=MaterialTheme.typography.labelMedium)
                }else Row(verticalAlignment=Alignment.CenterVertically){
                    Button({request.launch(permission)}){Text("Allow camera access")}
                    TextButton({
                        context.startActivity(android.content.Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                            android.net.Uri.fromParts("package",context.packageName,null)))
                    }){Text("Settings")}
                }
            }
            Row(Modifier.horizontalScroll(rememberScrollState()).padding(horizontal=8.dp),horizontalArrangement=Arrangement.spacedBy(6.dp)){
                scanModes.forEach{label->FilterChip(mode==label,{onMode(label)},{Text(label)},enabled=!locked)}
            }
            Row(Modifier.fillMaxWidth().padding(bottom=5.dp),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.SpaceEvenly){
                IconButton(onGallery,enabled=!locked){Icon(Icons.Default.PhotoLibrary,"Import from gallery",tint=Color.White)}
                IconButton({shoot()},enabled=capture!=null&&!locked,modifier=Modifier.size(60.dp).border(2.dp,mint,CircleShape)){
                    Box(Modifier.size(48.dp).background(if(locked||capture==null)Color.Gray else Color.White,CircleShape)){
                        Icon(Icons.Default.CameraAlt,"Capture",Modifier.align(Alignment.Center),tint=Color.Black)
                    }
                }
                IconButton(onDone,enabled=count>0&&!locked){Icon(Icons.Default.Collections,"Review scans",tint=if(count>0)mint else Color.Gray)}
            }
        }
    }
}




