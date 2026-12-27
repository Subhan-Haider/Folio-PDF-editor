package dev.folio

import androidx.compose.ui.geometry.Offset
import org.junit.Assert.*
import org.junit.Test

class CaptureGateTest {
    private val ready=Detection(listOf(Offset(.1f,.1f),Offset(.9f,.1f),Offset(.9f,.9f),Offset(.1f,.9f)),true,true)

    @Test fun rejectsDarkBlurDriftAndMissedFrames(){
        val gate=CaptureGate()
        for(t in 0L..3000L step 100L){
            assertEquals(0f,gate.progress(ready.copy(lit=false),t),0f)
        }
        assertEquals(0f,gate.progress(ready,3100),0f)
        assertTrue(gate.progress(ready,3400)>0f)
        assertEquals(0f,gate.progress(ready.copy(focused=false),3500),0f)
        assertEquals(0f,gate.progress(ready,3600),0f)
        assertEquals(0f,gate.progress(ready,4600),0f)
        for(i in 1..40){
            val shifted=ready.copy(corners=ready.corners.map{it+Offset(.004f*i,0f)})
            assertTrue(gate.progress(shifted,4600L+100L*i)<1f)
        }
    }

    @Test fun waitsForStablePageAndRequiresMovementBeforeRepeat(){
        val gate=CaptureGate()
        for(t in 0L..1300L step 100L) assertTrue(gate.progress(ready,t)<1f)
        assertEquals(1f,gate.progress(ready,1400),0f)
        gate.taken(ready.corners)
        assertTrue(gate.progress(ready,1800)<0)
        val missing=ready.copy(corners=emptyList())
        gate.progress(missing,1900)
        gate.progress(missing,2300)
        assertEquals(0f,gate.progress(ready,2400),0f)
    }
}
