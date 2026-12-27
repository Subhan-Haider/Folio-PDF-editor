# Folio scanner

Open Scan on Home or scroll the PDF toolbar to Scan. Allow camera access or choose the gallery icon. Tap a subject to focus. Use the torch in dim conditions. Tap Manual to enable Auto. The outline must stay within about 2.2 percent of the frame for 1.4 seconds while the exposure and sharpness checks pass. Move the sheet away between batch shots. Manual capture is always available with an active camera.

| Mode | Workflow |
| --- | --- |
| Document | Frame the full page. The crop follows the detected proportions, including A4, Letter and Legal. There is no physical-size calibration. |
| ID Card | Capture front and back. Adjacent card pairs in review order share a white A4 page on insertion. An unpaired side becomes its own page. |
| Book | Capture both pages. A dark gutter near the center divides the spread. A weak gutter falls back to halfway. Adjust each crop if needed. Curved lines are not dewarped. |
| Receipt | Fit the full receipt in one shot. Auto Enhance is selected. No stitching of overlapping shots. |
| Whiteboard | Background Whitening emphasizes strokes and removes color. Choose Original for colored markers. |
| Photo | Preserves color with Original. Use Full frame if edge detection picked an interior rectangle. |
| Batch | Keep shooting, then tap Done to review the queue. |
| QR / Barcode | Center the symbol and press the shutter. Select text to copy it. Codes are never opened automatically. |

In review, tap a page number. Crop shows the source image with four movable corners. Filters shows the corrected result. Adjust changes brightness, contrast and straightening. Rotation uses quarter turns. Pages moves, deletes or retakes the selected scan. Add returns to capture. Choose the insertion position immediately before Done. Insertion is a single undo step. Use Save PDF in the editor to export.

## Design and trade-offs

* [CameraX](https://developer.android.com/media/camera/camerax/architecture) binds preview, analysis and high-quality capture to one lifecycle and viewport. The [analyzer](https://developer.android.com/media/camera/camerax/analyze) drops old frames and throttles detection to roughly nine samples per second. The manual shutter captures independently. Detection runs again on the saved image.
* [OpenCV](https://opencv.org/license/) 4.12 uses Apache 2.0. It adds native binaries to the APK but provides local contours, perspective transforms and illumination correction. Android Bitmap and ExifInterface handle decoding and orientation. Preview uses a 1280-pixel long edge. Saved JPEGs use up to 3000 pixels or 2000 on smaller heaps. Source resolution can be lower. Unedited scans embed directly in PDF via PDFBox. [PdfRenderer](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer) renders the exported PDF in tests.
* [ML Kit Document Scanner](https://developers.google.com/ml-kit/vision/doc-scanner/android) provides a managed workflow with a smaller initial app footprint but requires Play services modules and offers less control over the live view. This build removes that scanner dependency. Existing bundled OCR remains separate. CameraX, AndroidX and ZXing use Apache 2.0. Review bundled notices before distribution.
* [Adobe Scan](https://www.adobe.com/devnet-docs/adobescan/android/en/scan.html) informed the capture and multipage review flow. No comparative accuracy or speed benchmark against commercial apps was performed.
* No document upload or generative model is used. The system gallery provider can fetch remote files. Originals are cached privately until exit. Stale captures older than a day are removed on launch. Inserted images remain in the private library even after undo. Save the PDF before closing. A process kill loses the pending queue.

## Verification

Run the Gradle tasks in RELEASE.md with an unlocked test device. CameraDeviceTest grants camera permission and takes a picture, so use a non-sensitive test scene. Unit tests cover crop geometry, rotation and capture gating. Instrumented tests use generated images for tilted sheets on dark and pale backgrounds, dark frames, long receipts, gutter splitting, curved strokes, paired card layout, filter processing, PDF insertion and reopening. These fixtures cannot establish real optical quality.

Field checks still needed include reflective ID cards, faint handwriting, book curvature, glare, focus hunting, sustained batch capture, low light, permission revocation and memory pressure. Check printed text at high zoom and all four crop edges before relying on a scan.
