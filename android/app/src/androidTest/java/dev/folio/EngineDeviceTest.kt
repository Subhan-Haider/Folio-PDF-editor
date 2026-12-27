package dev.folio

import androidx.test.platform.app.InstrumentationRegistry
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.pdmodel.encryption.InvalidPasswordException
import java.io.File
import org.junit.Assert.*
import org.junit.Test

class EngineDeviceTest {
    @Test fun roundTrip() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        PDFBoxResourceLoader.init(context)
        val dir = java.nio.file.Files.createTempDirectory(context.cacheDir.toPath(), "engine").toFile()
        try {
            val a = File(dir, "first.pdf")
            val b = File(dir, "second.pdf")
            val merged = File(dir, "combined.pdf")
            val single = File(dir, "single.pdf")
            val locked = File(dir, "protected.pdf")
            export(listOf(Page(null), Page(null, rotation = 90)), a)
            export(listOf(Page(null)), b)
            val first = pages(a)
            assertEquals(2, first.size)
            export(first.reversed() + pages(b) + first.last(), merged)
            val result = pages(merged)
            assertEquals(4, result.size)
            assertTrue(render(result.first(), 200).height < 200)
            assertTrue(render(result[1], 200).height > 200)
            export(result.take(1), single, quality = 65)
            assertEquals(1, pages(single).size)
            assertTrue(render(pages(single).first(), 200).height < 200)
            val marked = Page(null, marks=listOf(qr("round trip")))
            export(listOf(marked),single)
            assertEquals("round trip",decodeCode(pages(single).first()))
            assertEquals(android.graphics.Color.BLACK,render(Page(null,filter="Invert"),100).getPixel(20,20))
            export(result, locked, password = "sample-pass")
            try {
                PDDocument.load(locked).close()
                fail("File opened without its password")
            } catch (_: InvalidPasswordException) { }
            PDDocument.load(locked, "sample-pass").use { assertEquals(4, it.numberOfPages) }
        } finally {
            dir.deleteRecursively()
        }
    }
}

