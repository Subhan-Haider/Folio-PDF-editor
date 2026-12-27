package dev.folio

import android.graphics.*
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.pdmodel.PDPage
import com.tom_roush.pdfbox.pdmodel.PDPageContentStream
import com.tom_roush.pdfbox.pdmodel.common.PDRectangle
import com.tom_roush.pdfbox.pdmodel.encryption.AccessPermission
import com.tom_roush.pdfbox.pdmodel.encryption.StandardProtectionPolicy
import com.tom_roush.pdfbox.pdmodel.graphics.image.JPEGFactory
import com.tom_roush.pdfbox.pdmodel.graphics.image.LosslessFactory
import com.tom_roush.pdfbox.text.PDFTextStripper
import java.io.File
import java.util.UUID
import kotlin.math.roundToInt

private fun File.pdf() = extension.equals("pdf", true)
private inline fun <T> File.renderer(block: (PdfRenderer) -> T): T {
    val fd = ParcelFileDescriptor.open(this, ParcelFileDescriptor.MODE_READ_ONLY)
    val renderer = try { PdfRenderer(fd) } catch (e: Exception) { fd.close(); throw e }
    return renderer.use(block)
}

fun pages(file: File): List<Page> {
    if (file.pdf()) return file.renderer { pdf -> List(pdf.pageCount) { Page(file, it) } }
    dimensions(Page(file))
    return listOf(Page(file))
}

private fun dimensions(page: Page): Pair<Int, Int> {
    val file = page.file ?: return 595 to 842
    if (file.pdf()) return file.renderer { it.openPage(page.index).use { p -> p.width to p.height } }
    val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(file.path, options)
    require(options.outWidth > 0 && options.outHeight > 0) { "Unsupported image" }
    return options.outWidth to options.outHeight
}

fun render(page: Page, width: Int): Bitmap {
    val (w, h) = dimensions(page)
    val scale = minOf(width.toDouble() / (if (page.rotation % 180 == 0) w else h),
        4096.0 / maxOf(w,h), kotlin.math.sqrt(6_000_000.0 / w / h))
    val base = Bitmap.createBitmap((w * scale).roundToInt().coerceAtLeast(1),
        (h * scale).roundToInt().coerceAtLeast(1), Bitmap.Config.ARGB_8888)
    base.eraseColor(Color.WHITE)
    val file = page.file
    if (file != null && file.pdf()) {
        file.renderer { it.openPage(page.index).use { p ->
            p.render(base, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
        } }
    } else if (file != null) {
        val options = BitmapFactory.Options().apply {
            inSampleSize = Integer.highestOneBit((1 / scale).toInt().coerceAtLeast(1))
        }
        val src = requireNotNull(BitmapFactory.decodeFile(file.path, options))
        Canvas(base).drawBitmap(src, null, Rect(0,0,base.width,base.height), Paint(Paint.FILTER_BITMAP_FLAG))
        src.recycle()
    }
    val upright = if (page.rotation % 360 == 0) base else Bitmap.createBitmap(
        base, 0, 0, base.width, base.height, Matrix().apply { setRotate(page.rotation.toFloat()) }, true
    ).also { if (it !== base) base.recycle() }
    val result = if (page.filter == "Original") upright else filtered(upright, page.filter)
    if (result !== upright) upright.recycle()
    if (page.marks.isEmpty()) return result
    val mutable = if (result.isMutable) result else result.copy(Bitmap.Config.ARGB_8888, true)
    val canvas = Canvas(mutable)
    page.marks.forEach { mark -> canvas.save(); paint(canvas, mark); canvas.restore() }
    return mutable
}

fun extract(page: Page): String {
    val file = page.file ?: return ""
    if (!file.pdf()) return ""
    return PDDocument.load(file).use { doc ->
        PDFTextStripper().apply { startPage = page.index + 1; endPage = startPage }.getText(doc)
    }
}

fun export(pages: List<Page>, out: File, password: String = "", quality: Int = 0) {
    require(pages.isNotEmpty() && quality in 0..100)
    require(pages.none { it.file == out })
    val sources = mutableMapOf<File, PDDocument>()
    try {
        PDDocument().use { doc ->
            for (page in pages) {
                if (Thread.currentThread().isInterrupted) throw InterruptedException()
                val file = page.file
                if (quality == 0 && page.filter == "Original" && page.marks.isEmpty() &&
                    (file == null || file.pdf())) {
                    val target = if (file == null) PDPage(PDRectangle(595f,842f)).also(doc::addPage)
                    else {
                        val src = sources.getOrPut(file) { PDDocument.load(file) }.getPage(page.index)
                        doc.importPage(src).apply { resources = src.resources }
                    }
                    target.rotation = Math.floorMod(target.rotation + page.rotation, 360)
                    continue
                }
                val (w,h) = dimensions(page)
                val scale = if (file != null && !file.pdf()) 842f / maxOf(w,h) else 1f
                val box = if (page.rotation % 180 == 0) PDRectangle(w*scale,h*scale)
                          else PDRectangle(h*scale,w*scale)
                val target = PDPage(box)
                doc.addPage(target)
                if(quality==0 && file!=null && file.name.startsWith("Scan-") && file.extension=="jpg" &&
                    page.marks.isEmpty() && page.rotation==0 && page.filter=="Original"){
                    val jpeg=file.inputStream().use{JPEGFactory.createFromStream(doc,it)}
                    PDPageContentStream(doc,target).use{it.drawImage(jpeg,0f,0f,box.width,box.height)}
                    continue
                }
                val bitmap = render(page, if (quality == 0) 2000 else 600 + quality * 14)
                try {
                    // The page is composited on white. Avoid allocating a redundant PDF soft mask.
                    bitmap.setHasAlpha(false)
                    val image = if (quality == 0) LosslessFactory.createFromImage(doc, bitmap)
                        else JPEGFactory.createFromImage(doc, bitmap, quality / 100f)
                    PDPageContentStream(doc, target).use {
                        it.drawImage(image, 0f, 0f, box.width, box.height)
                    }
                } finally { bitmap.recycle() }
            }
            if (password.isNotEmpty()) {
                doc.protect(StandardProtectionPolicy(UUID.randomUUID().toString(), password, AccessPermission())
                    .apply { encryptionKeyLength = 256 })
            }
            doc.save(out)
        }
    } finally {
        sources.values.forEach { it.close() }
    }
}

