package dev.folio

import android.graphics.*
import androidx.test.platform.app.InstrumentationRegistry
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import java.io.File
import org.junit.Assert.*
import org.junit.Test

class ScanPipelineTest {
    @Test fun bookCardsAndPdf(){
        val context=InstrumentationRegistry.getInstrumentation().targetContext
        PDFBoxResourceLoader.init(context)
        val folder=java.nio.file.Files.createTempDirectory(context.cacheDir.toPath(),"scanTest").toFile()
        try {
            val b=Bitmap.createBitmap(1000,640,Bitmap.Config.ARGB_8888)
            val c=Canvas(b)
            c.drawColor(Color.WHITE)
            val ink=Paint(Paint.ANTI_ALIAS_FLAG).apply{color=Color.BLACK;strokeWidth=5f;style=Paint.Style.STROKE}
            c.drawLine(495f,0f,495f,640f,ink)
            repeat(6){i->
                val y=100f+i*70f
                c.drawPath(Path().apply{moveTo(40f,y);quadTo(250f,y-85f,470f,y);moveTo(520f,y);quadTo(790f,y-75f,940f,y)},ink)
            }
            val source=File(folder,"spread.jpg")
            source.outputStream().use{b.compress(Bitmap.CompressFormat.JPEG,95,it)}
            val book=inspectScan(source,"Book")
            assertEquals(2,book.size)
            assertEquals(.495f,book.first().corners[1].x,.04f)
            val card=ScanItem(source,"ID Card",fullFrame)
            val scans=saveScans(book+card+card,folder)
            assertEquals(3,scans.size)
            val sheet=render(scans.last(),320)
            assertTrue(sheet.height>sheet.width)
            val pdf=File(folder,"scans.pdf")
            export(listOf(Page(null))+scans+Page(null),pdf)
            val result=pages(pdf)
            assertEquals(5,result.size)
            val left=render(result[1],320)
            assertTrue(left.height>left.width)
            assertTrue((0 until left.height).any{Color.red(left.getPixel(145,it))<150})
        } finally {folder.deleteRecursively()}
    }
}
