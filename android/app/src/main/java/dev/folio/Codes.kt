package dev.folio

import android.graphics.Bitmap
import com.google.zxing.*
import com.google.zxing.common.HybridBinarizer

fun qr(value:String):Mark {
    val bits=MultiFormatWriter().encode(value,BarcodeFormat.QR_CODE,512,512,mapOf(EncodeHintType.CHARACTER_SET to "UTF-8"))
    val pixels=IntArray(bits.width*bits.height){if(bits[it%bits.width,it/bits.width]) -16777216 else -1}
    return Mark("Image",ratio=1f,image=Bitmap.createBitmap(pixels,bits.width,bits.height,Bitmap.Config.ARGB_8888))
}

fun decodeCode(page:Page):String {
    val b=render(page,1550)
    return readCode(b)
}

fun readCode(b:Bitmap):String {
    val pixels=IntArray(b.width*b.height)
    b.getPixels(pixels,0,b.width,0,0,b.width,b.height)
    val src=RGBLuminanceSource(b.width,b.height,pixels)
    return try { MultiFormatReader().decode(BinaryBitmap(HybridBinarizer(src)),mapOf(DecodeHintType.TRY_HARDER to true)).text }
    catch(e:NotFoundException){error("No readable barcode found on this page")}
}

