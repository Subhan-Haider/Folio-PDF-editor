package dev.folio

import android.graphics.*
import org.junit.Assert.*
import org.junit.Test

class VisionTest {
    private fun sheet(bg:Int):Bitmap {
        val b=Bitmap.createBitmap(600,800,Bitmap.Config.ARGB_8888)
        val c=Canvas(b)
        c.drawColor(bg)
        val paint=Paint().apply{color=Color.WHITE}
        c.drawPath(Path().apply{
            moveTo(110f,70f); lineTo(510f,115f); lineTo(530f,745f); lineTo(60f,695f); close()
        },paint)
        paint.color=Color.BLUE
        c.drawCircle(300f,400f,65f,paint)
        return b
    }

    @Test fun tiltedPaperOnDarkAndPaleBackground() {
        for(bg in listOf(Color.BLACK,Color.rgb(221,221,221))) {
            val b=sheet(bg)
            val d=detect(b)
            assertEquals(4,d.corners.size)
            assertEquals(110f/600,d.corners.first().x,.02f)
            val result=processScan(b,d.corners,Adjust())
            assertTrue(result.width in 455..490)
            assertTrue(result.height in 610..650)
            assertEquals(Color.BLUE,result.getPixel(result.width/2,result.height/2))
            for(x in listOf(15,result.width-15))for(y in listOf(15,result.height-15))
                assertEquals(Color.WHITE,result.getPixel(x,y))
        }
    }

    @Test fun enhancementsAndRotation() {
        val b=sheet(Color.BLACK)
        for(filter in scanFilters) {
            val flat=processScan(b,fullFrame,Adjust(filter,turns=1))
            assertEquals(800,flat.width)
            assertEquals(600,flat.height)
            val center=flat.getPixel(400,300)
            if(filter=="Original")assertEquals(Color.BLUE,center)
            if(filter=="Grayscale")assertEquals(Color.red(center),Color.blue(center))
        }
        val bright=processScan(b,fullFrame,Adjust(brightness=60f,angle=2f))
        assertEquals(60,Color.red(bright.getPixel(300,400)))
    }

    @Test fun qualityGateGutterAndLongReceipt() {
        val b=Bitmap.createBitmap(800,600,Bitmap.Config.ARGB_8888)
        val c=Canvas(b)
        c.drawColor(Color.BLACK)
        val d=detect(b)
        assertFalse(d.lit)
        assertFalse(d.focused)
        assertTrue(d.corners.isEmpty())
        c.drawColor(Color.WHITE)
        c.drawRect(345f,0f,355f,600f,Paint())
        assertEquals(.4375f,gutter(b),.025f)
        c.drawColor(Color.BLACK)
        c.drawRect(30f,230f,770f,355f,Paint().apply{color=Color.WHITE})
        val corners=detect(b).corners
        assertEquals(4,corners.size)
        val receipt=processScan(b,corners,Adjust())
        assertTrue(receipt.width>5*receipt.height)
    }
}
