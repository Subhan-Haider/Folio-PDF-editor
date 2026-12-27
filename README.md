<img src="public/folio-180.png" alt="" width="72" height="72">

# Folio PDF Editor

Folio is a PDF editor and document scanner built with Next.js, TypeScript and Python. Open a PDF, scan paper pages, or start with a blank document. Edit text overlays, place signatures, organize pages and export a finished copy from the same workspace.

[Screenshots](#screenshots) · [Quick start](#quick-start-on-windows) · [Design and test report](design/README.md) · [PNG logo](public/folio-512.png)

## Screenshots

Select any screenshot to open it at full size.

| Desktop editor | Dark mode |
| :---: | :---: |
| [![Annual report open in Folio with page thumbnails and editing tools](design/editor-desktop.png)](design/editor-desktop.png) | [![The same report surrounded by dark toolbars and side panels](design/dark-desktop.png)](design/dark-desktop.png) |

### Scan a document on your phone

| 1. Capture | 2. Adjust the crop | 3. Review and add |
| :---: | :---: | :---: |
| [![Camera preview with the detected page outlined in green](design/scan-mobile.png)](design/scan-mobile.png) | [![Four draggable crop handles around the photographed page](design/crop-mobile.png)](design/crop-mobile.png) | [![Straightened page with filter previews and the Add scans button](design/review-mobile.png)](design/review-mobile.png) |

<details>
<summary>More screenshots of the mobile editor, filters and export options</summary>

| Phone editor | Tablet editor |
| :---: | :---: |
| [![Report with the phone editor's bottom toolbar](design/editor-mobile.png)](design/editor-mobile.png) | [![Report in the tablet workspace](design/editor-tablet.png)](design/editor-tablet.png) |

| Compare filters | Export a document |
| :---: | :---: |
| [![Before and after views separated by a draggable divider](design/filter-preview.png)](design/filter-preview.png) | [![Export dialog with format choices and an output preview](design/export.png)](design/export.png) |

</details>

## Quick start on Windows

Install Node.js 24 and Python with pip. Microsoft Edge is required for the browser tests. In PowerShell, run these commands from the repository root.

```powershell
npm.cmd ci
python -m pip install uv
python -m uv venv --python 3.12
python -m uv pip install --python .venv/Scripts/python.exe -r requirements.txt
npm.cmd run dev -- -p 3111
```

Open [Folio](http://localhost:3111). The Next.js app starts the Python processor when needed. Keep the terminal open while editing. For a local production build, run `npm.cmd run build` followed by `npm.cmd start -- -p 3111`.

## First document

1. Choose **Open PDF**, **New blank PDF** or **Scan document**.
2. Press **Ctrl+K** to find tools or **Ctrl+F** to search the document.
3. Choose **Download** to save a PDF, or **Export** for additional output options.

Basic editing and OCR run in the browser. Advanced tools send selected content to the application server. See [file handling](FILE_HANDLING.md) before using a remote installation.

## Editing

Open a PDF or create a blank page. Sign lets you draw, type or upload. Insert adds initials, shapes, stamps, QR codes, watermarks, date and time labels, comments and fillable text fields. With Text, Image or Highlight, tap a page to place the object.

Drag objects and their corner handles. Drag the circular handle to rotate. Shift preserves proportions or snaps rotation to 15° increments. Signatures, groups and QR codes resize proportionally by default. Double-click text or use the pencil button. Use the gear button for coordinates, sizing, color, layers, grid snapping and moving objects between pages. Coordinates refer to the object's center in displayed page points.

Use Multi or Shift-click to select more than one object. The properties panel offers grouping, alignment and spacing. Select layer names to reach covered objects. Lock prevents direct editing. Hidden layers are omitted from downloads.

- Arrows nudge selected objects. Shift increases the step. With no selection, left and right navigate pages.
- Escape cancels a drag or deselects. Delete removes selected objects.
- Ctrl/Cmd with A, C, X, V or D selects all visible objects, copies, cuts, pastes or duplicates. The clipboard is internal.
- Ctrl/Cmd with O, S, Z or Y opens, downloads, undoes or redoes.
- Pinch to zoom and use two fingers to pan. The Hand tool pans with a mouse.

## Storage and output

Autosave is optional. It stores one session including the original PDF, artwork, signatures and history in this browser's IndexedDB. Pause briefly after editing before closing. Restore or forget the saved session on the starting screen. Turning autosave off clears the stored session. Download separately to keep a finished file.

Objects stay editable in the session. Export embeds their artwork as transparent PNGs over the original pages and includes a text layer for basic Latin text boxes. Reopening the PDF does not reconstruct editor layers. Comments are visible notes. Signatures are visual marks without certificate validation. New form fields are fillable PDF text widgets. At non-right-angle rotations the visible border rotates while the input area uses the axis-aligned bounding rectangle. Existing PDF content cannot be selected as editor objects. Keep the original since rebuilding edited pages may lose existing forms, outlines or signature validity. Opening protected PDFs requires the correct password. Autosave stores the unlocked working copy. Use Protect to encrypt an exported file.

## Implementation and tests

Next.js App Router, React, Tailwind and Lucide provide the workspace. app/page.tsx manages document history and persistence. app/objects.tsx handles pointer gestures and object operations. app/art.ts uses Konva transforms, canvas and qrcode. app/composer.tsx handles object creation. app/engine.tsx renders with PDF.js and exports with pdf-lib. When upgrading pdfjs-dist, copy node_modules/pdfjs-dist/build/pdf.worker.min.mjs to public again.

Playwright tests cover basic document workflows, exported signature placement on cropped and rotated pages, history, grouping, layers, clipboard, forms, autosave, emulated mobile touch and insertion. Tests use Microsoft Edge and port 3111. Run on physical devices for stylus and browser-specific behavior.


## Phones and tablets

Tap the book button beside the zoom controls for **Reading mode**. Tap the pencil to return to editing. In Single view at 100% zoom or less, swipe sideways to turn pages. Pinch over the text you want to enlarge, then drag to pan.

On a phone in portrait, the bottom bar opens **Pages**, **Text**, **Capture**, **Properties** and **Tools**. Select an object to see its actions, swipe the action bar for more, or adjust opacity in **Properties**. In landscape, use the panel buttons in the editing toolbar.

Open [Scan](design/pdf-scan-mobile.png) to straighten existing PDF pages. All pages are selected by default. Swipe to a page and tap **Current page** or enter a range. Tap **Preview changes**, then [Compare](design/pdf-compare-mobile.png) to drag the divider before applying. Use **Camera or gallery** to add new scans instead.

In the [mobile scanner](design/scan-mobile.png), pick a mode below the camera and use the round shutter or turn on **Auto**. In [Crop](design/crop-mobile.png), drag the corners to adjust the outline. Tap **Preview** to open [Filters](design/review-mobile.png). Use the magnifier to inspect fine print, drag to pan, and tap it again to fit the photo. **Add scans** inserts the reviewed batch.

## Page and file tools

- Open or drop one or more PDFs, JPGs, PNGs, DOCX, XLSX or PPTX files. Dropping files over an open document starts Merge. The Open button replaces the session.
- Merge previews incoming pages. Deselect unwanted pages, drag the grips and choose an insertion point. With all imported pages selected a grip moves one page. With a subset selected a grip on a selected page moves the subset.
- Organize edits the live document. Click thumbnails to select, then drag a grip or use the operation buttons. Close the tool to undo or redo. Crop margins are percentages of the displayed page. Cropping is not secure redaction. Resize fits proportionally. Page numbering uses the current order when applied.
- Split previews output groups without editing the workspace. For example, enter `1-3; 4,6; 5` in Ranges to produce three files. Download a group or the entire ZIP. Extract accepts comma-separated page ranges.
- Convert and Compress use the current edited pages. Word can contain page images or extracted text. PowerPoint uses page images. Excel extracts detected tables or lines of text. HTML includes images. Text-based modes require selectable text. DOCX import places inline images on separate pages, XLSX imports cached cell values and PPTX supports basic text, tables and pictures. These imports simplify fonts, complex layouts, charts and unsupported scripts. Legacy binary Office files are unsupported.
- JPEG compression converts pages to pixels, which flattens text and fields. Lossless recompresses PDF streams and removes document metadata. Compare the actual sizes since output can grow. Downloaded variants leave the open session editable.
- Scan runs OpenCV edge detection and perspective correction on existing pages with a line-based deskew fallback. Import camera photos through Open or Merge. It needs a visible outline or straight lines. Scan and Filters rasterize page backgrounds. Existing editor objects remain separate at their page coordinates. Check alignment when the scan changes perspective. Native annotations can become flat artwork.
- Protect applies to its downloaded copy. Export provides Save As, printing through the browser PDF viewer, metadata removal, annotation flattening and structural rewriting with pikepdf for readable files. Repair cannot recover missing content or files that fail to open. Removing metadata is not a comprehensive privacy scrub.

## Local processing and deployment

The editor uses a growing PDF source pool to preserve undo across imports and background edits. Each page instance has a stable ID and a one-based source index. Autosave can include deleted pages, pre-crop content and previous edits. Disable it or forget the saved session when finished on a shared computer.

Basic editing, merging, splitting and page ordering run in the browser. PDF.js uses its bundled worker. Server tools post file bytes to the same-origin Next.js route in app/api/process. This includes protected and Office input, conversions, compression, scan, filters, crop, resize, encryption, repair and flattening. process_pdf.py runs in a separate Python process with pipe input and output. No document database or external conversion service is used. Run from this project directory with the Python environment available. Requests are limited to 150 MB and the processor has a two-minute timeout. Large files can hit browser or server memory limits.

Designed for local use. A remote deployment sends processed pages and supplied passwords to that host. Before exposing the service publicly, review process isolation, authentication, resource limits and licensing, particularly PyMuPDF's AGPL or commercial terms.


## Camera, recognition and navigation

**Choose from gallery** checks each photo separately for a document outline using edge contrast and background colors. On phones, gallery imports open in **Crop**. Check the corners, drag to adjust, or use **Detect edges** to retry. If no outline is found, a new photo keeps its full frame. Tap **Preview** to check the corrected scan and choose a filter.

Under **Flash**, choose **Off** (default), **Stay on** for continuous light during the preview, or **On capture** for a single shot. On capture works with the shutter and automatic capture. Folio uses the camera flash when available or briefly lights the torch before taking the picture. Options depend on the selected camera and browser. Stopping the camera releases the light and resets the choice to Off.

For soft print, try **Clear text** during scan review or in **Filters** for existing PDF pages. Enter the page number to target one page. If letters still blend together, retake the photo with the page filling the frame and the camera focused on the text.

On phones, tap **Capture** in the bottom bar. Keep all four corners visible and move close enough to fill the frame. The scanner tries a higher-resolution [still exposure](https://developer.mozilla.org/en-US/docs/Web/API/ImageCapture/takePhoto) on supported cameras and falls back to the video frame when the crop cannot be matched. Auto capture is optional.

In **Review scans**, choose **Enhance** for fine print on colored documents or **No shadow** for uneven lighting. Swipe the filter strip on phones. Adjust **Strength** and tap **Compare** to see the same crop without the effect. Comparison only changes the preview. **Original** preserves the corrected crop without further color processing or JPEG compression. **Add scans** uses the selected filter on each page.

Camera filters run in the browser. The implementation estimates local paper brightness from light pixels and limits correction on saturated graphics. This follows the local background estimation approach discussed in [Removing Shadows from Images of Documents](https://web.ece.ucsb.edu/~psen/Papers/ACCV16_RemovingShadows.pdf). Sharpening cannot restore missing detail from a small or out-of-focus capture.

Choose **Camera** from the header before opening a document or while editing. Grant camera permission on localhost or HTTPS, or import photos. Check the four corners and adjust them before insertion. Camera captures start a new PDF or append as a batch. Undo removes an appended batch. The scanner accepts up to 12 images of up to 30 MB each and limits each image to 3200 pixels on the longest side and 8 megapixels. Detection checks for four connected edges on light or dark backgrounds. Leave a visible border around the sheet. If no reliable outline is found, the scanner keeps the current crop and offers manual adjustment. ID uses a card ratio, receipt increases contrast, and book splits down the middle. These modes do not dewarp curved paper.

Use **Scan** for server-side correction of an existing PDF page. Perform perspective changes before OCR. Re-run recognition after Scan. Filters include background whitening, shadow reduction, denoising, enhancement, saturation and sharpness. Choose Preview changes to compare the processed pages before applying.

**OCR** defaults to the current page. Clear the page field to process all pages. Recognition uses locally hosted Tesseract.js with English, Spanish and French packs. The install script copies the worker, WASM bundles and language data into public/ocr. Run `node assets.mjs` after a dependency upgrade or if npm lifecycle scripts were disabled. No remote OCR API is involved. Recognition reads the underlying page without new editor objects. Check results before relying on them. Recognizing digital text can produce duplicate search hits. The exported hidden text uses Helvetica with limited Latin coverage. The text download preserves the recognized Unicode string. OCR is undoable.

Use **Search** or Ctrl/Cmd+F to find pages, read OCR, navigate internal outline destinations and session bookmarks, or download source attachments. Attachment names receive a .download suffix. Bookmarks remain in session state. Source outlines and attachments can disappear when rebuilding a PDF. In Continuous and Facing views click an inactive page before editing it. Canvases outside the viewport margin release their pixel buffers. The editor retains original bytes, page metadata, DOM nodes and editing history in memory.

Use the plus next to the filename to open a second document tab. Click a filename to rename it or choose Duplicate document in the page panel. Tabs live in memory. Switching tabs turns off autosave to avoid replacing the one recovery slot. Download important work from each tab before leaving.

Insert supports underline, strikeout and freehand overlays. Select a Text object to adjust font, emphasis or alignment. Select a signature or initials to save one reusable signature locally. It is unencrypted in this browser profile. Use the trash icon beside the saved signature to forget it. Copies in documents and autosave are separate. Copy to other pages places an object at the same relative location with proportional scaling.

Convert also exports WebP, BMP, TIFF and SVG. Use Open or Merge to import WebP, BMP and TIFF through the local processing service. TIFF uses a source preview. The current implementation supports SVG output only.

## Validation and planning

Run `npm.cmd test` with the editor running on port 3111. In addition, run these Python checks from the project directory.

```powershell
.venv/Scripts/python.exe backend_test.py
.venv/Scripts/python.exe formats_test.py
.venv/Scripts/python.exe filters_test.py
.venv/Scripts/python.exe edges_test.py
node edges.test.mjs
node mobile.test.mjs
node live-edges.test.mjs
node scan-filters.test.mjs
```

Review [product research](PRODUCTS.md), [technical comparison](STACK.md), [file processing limits](FILE_HANDLING.md) and the [prioritized inventory](ROADMAP.md) before planning a public deployment.

## Automatic PDF metadata

Open **Document info → PDF metadata** in the properties panel. Folio keeps existing standard title, author, subject and keyword values when available. Blank titles use the output filename. Automatic metadata adds Folio as creator and producer and updates the modification date. Set **Website URL** to include an optional custom Website property. A bare domain defaults to HTTPS. The URL is saved as data without visiting the site. Some PDF readers hide custom properties. It does not create a link on the page.

Automatic metadata rewrites PDF bytes, which can invalidate certificate signatures. Disable it before downloading an unchanged signed original. Turning it off skips additions. **Export → Remove metadata** strips document-level properties from a separate copy. Run `node metadata.test.mjs` with the editor running to check the output.
