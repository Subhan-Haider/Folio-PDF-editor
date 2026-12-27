# Folio for Android

Open this directory as its own Android Studio project. See [build, signing and Play checklist](RELEASE.md). The existing Next.js and Python app is independent. No backend credentials or generative AI services are needed.

## Try it

1. Choose PDFs or JPEG/PNG files together, create a blank A4 page, or use the [offline camera scanner](SCANNER.md). The private library holds imported originals. Opening another file appends pages. Close discards the workspace so you can start fresh.
2. Tap a thumbnail. The horizontal tool rows scroll. Pinch to zoom, drag an overlay, use its corner to resize, or use the selection actions. Draw, type or import a signature. A saved drawing stays in private app storage until forgotten. A signature is a visual mark, not a certificate signature.
3. Pages moves or rotates the current page. Extract accepts one-based ranges such as 3,1-2. Filters affect the underlying page. Codes reads the current page or inserts a QR image. Export offers current-page images and Latin-script OCR, original PDF text, compression and an optional PDF password.
4. Save PDF prepares a copy. Choose Save copy or Share. Only the prepared output is shared. Cache files older than a day are cleared on the next launch. Share targets and selected storage providers may sync their own copies.

## Scope and risks

* Save before leaving. Process death loses edits. Favorites apply to imports. Deleting an import removes the private copy only. Shared files and exported copies persist independently.
* Untouched PDF pages use PDFBox import. Edited or filtered pages use a flattened bitmap. Compression rasterizes every page and may increase size. The comparison uses combined source file sizes. Original text extraction ignores overlays. Never use overlays for secure redaction.
* Protected input, editing original PDF text, interactive forms, reliable link or bookmark preservation, metadata sanitization, Office conversion, searchable OCR layers, PDF/A, print, batch splitting, document comparison and automatic repair are outside this build. Page reorder uses buttons. Crop and perspective controls are available during scan review.
* Scanning uses bundled OpenCV and CameraX. See [bundled recognition](https://developers.google.com/ml-kit/vision/text-recognition/v2/android). Test physical cameras separately. Large or malformed inputs may exhaust resources. Cancellation can be delayed until blocking work returns.
* UI references include [Adobe signing](https://www.adobe.com/devnet-docs/acrobat/android/en/signing.html), [Xodo signature reuse](https://feedback.xodo.com/support/solutions/articles/35000202846-signing-documents-and-saving-signatures) and [PDFgear annotations](https://www.pdfgear.com/pdf-editor-reader/how-to-edit-a-pdf-on-android.htm).

