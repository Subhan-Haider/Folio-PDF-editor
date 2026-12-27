package dev.folio

import androidx.compose.ui.geometry.Offset
import org.junit.Assert.*
import org.junit.Test

class CropTest {
    @Test fun rejectsCrossedCornersAndCollapsedEdges() {
        assertTrue(validCrop(fullFrame))
        assertFalse(validCrop(fullFrame.reversed()))
        assertFalse(validCrop(listOf(fullFrame[0],fullFrame[2],fullFrame[1],fullFrame[3])))
        assertFalse(validCrop(fullFrame.toMutableList().apply{set(0,Offset(.999f,0f))}))
        assertTrue(validCrop(fullFrame.toMutableList().apply{set(0,Offset(.28f,.1f))}))
    }
}
