<p align="center">
  <a href="https://pdf.subhanh.com/"><img src="public/folio-180.png" alt="Open Folio" width="76" height="76"></a>
</p>

<h1 align="center">Folio PDF Editor</h1>

<p align="center">
  Scan, edit and sign PDFs on your phone or computer.
</p>

<p align="center">
  <strong><a href="https://pdf.subhanh.com/">Open Folio ↗</a></strong> &nbsp;·&nbsp;
  <a href="#screenshots">Screenshots</a> &nbsp;·&nbsp;
  <a href="#quick-start">Run locally</a> &nbsp;·&nbsp;
  <a href="android/README.md">Android</a> &nbsp;·&nbsp;
  <a href="#file-handling">File handling</a>
</p>

[![Folio desktop editor showing a four-page report, page thumbnails and the properties panel](design/editor-desktop.png)](design/editor-desktop.png)

## What you can do

| Task | In Folio |
| --- | --- |
| **Scan** | Capture a document, ID card, receipt or book. Adjust the corners, correct perspective and compare filters. |
| **Edit and sign** | Add text, images, highlights, QR codes and fillable fields. Draw, type or upload a signature, then drag it into place. |
| **Organize** | Merge files, reorder thumbnails, rotate or crop pages, and split a PDF into separate downloads. |
| **Read and search** | Search selectable text or run OCR on scans in English, Spanish or French. Navigate by page, bookmark or outline. |
| **Open dynamic forms** | View supported Adobe XFA forms in the web app, fill permitted fields and save a draft copy. |
| **Export** | Save a PDF, export pages as images, convert to Office formats, extract text or compress a copy. |

Editing and OCR run in your browser. Some tools send documents or selected pages to the application server. Read [File handling](#file-handling) before opening sensitive files on a hosted instance.

## Screenshots

### From camera to PDF

| 1. Capture | 2. Adjust the crop | 3. Review and add |
| :---: | :---: | :---: |
| [![Camera preview with the detected page outlined in green](design/scan-mobile.png)](design/scan-mobile.png) | [![Four crop handles around the photographed page](design/crop-mobile.png)](design/crop-mobile.png) | [![Straightened page with filter previews and the Add scans button](design/review-mobile.png)](design/review-mobile.png) |

Tap **Capture** on a phone or **Camera** on desktop. Keep all four corners in view. Use the shutter or turn on **Auto** for a steady shot. Check the crop, tap **Preview** and choose **Add scans** to create a PDF or append pages to the open document.

<details>
<summary><strong>See the phone and tablet editors</strong></summary>

| Phone | Tablet |
| :---: | :---: |
| [![Phone editor with the bottom toolbar](design/editor-mobile.png)](design/editor-mobile.png) | [![Annual report in the tablet workspace](design/editor-tablet.png)](design/editor-tablet.png) |

</details>

<details>
<summary><strong>See dark mode, filter comparison and export options</strong></summary>

[![Desktop editor in dark mode](design/dark-desktop.png)](design/dark-desktop.png)

| Compare filters | Export a document |
| :---: | :---: |
| [![Before and after views separated by a draggable divider](design/filter-preview.png)](design/filter-preview.png) | [![Export formats and output preview](design/export.png)](design/export.png) |

</details>

## Quick start

The web app uses Next.js and a Python processor. For the native app, open the [Android Studio project](android/README.md) and follow its [build guide](android/RELEASE.md).

### Run the web app on Windows

Install **Node.js 24** and **Python with pip**. Open PowerShell in the repository root and run the following commands.

```powershell
npm.cmd ci
python -m pip install uv
python -m uv venv --python 3.12
python -m uv pip install --python .venv/Scripts/python.exe -r requirements.txt
npm.cmd run dev -- -p 3111
```

Open [localhost:3111](http://localhost:3111) and keep the terminal running. Next.js starts the Python processor when a tool needs it. Camera access requires localhost or HTTPS and permission from your browser.

<details>
<summary>Production build and local assets</summary>

Stop the development server before starting the production build on the same port.

```powershell
npm.cmd run build
npm.cmd start -- -p 3111
```

The install script copies the PDF.js worker and form stylesheet along with the Tesseract.js worker, WebAssembly bundles and language data into `public/`. Run `node assets.mjs` after upgrading those dependencies or if installation scripts were disabled.

</details>

### Make your first PDF

1. Choose **Open PDF**, **New blank PDF** or **Scan document**.
2. Choose **Sign** to place a signature, or select **Text**, **Image** or **Highlight** and tap the page.
3. Drag to position the object. Use a corner to resize it and the circular handle to rotate it.
4. Choose **Download** to save a PDF. For another format or a specific page range, choose **Export**.

Folio edits objects you add over a page. Existing PDF text and images stay part of the source page. Keep the original and download a separate finished copy.

## User guide

<details>
<summary><strong>Dynamic PDF forms that ask for Adobe Reader</strong></summary>

Choose **Open PDF** and select one file. Folio opens supported dynamic XFA forms in a separate browser viewer. Use the arrows to change pages and the zoom buttons to inspect small fields. The original PDF stays intact. **Original** downloads the unchanged file.

If the document allows filling, enter values and choose **Save draft** before closing. Folio reopens the draft in memory and checks edited controls before offering the download. If a value fails that check, the form stays open. XFA drafts are separate from editor autosave, metadata changes and merging.

The viewer does not run embedded form scripts, perform official validation, generate barcodes or verify digital signatures. Calculations, conditional sections and some choices may be incomplete. Editing can invalidate a signature. Use desktop Adobe Acrobat Reader when the issuer requires it, including for [Canada's CIT 0002 form](https://www.canada.ca/en/immigration-refugees-citizenship/services/application/application-forms-guides/cit0002.html).

</details>

<details>
<summary><strong>Editing, layers and signatures</strong></summary>

**Insert** adds initials, shapes, arrows, stamps, QR codes, watermarks, dates, comments, fillable text fields, underline, strikeout and freehand marks. Double-click a text object or use the pencil to edit it. Select text to change the font, emphasis or alignment.

- Hold **Shift** to keep proportions while resizing or snap rotation to 15° increments. Signatures, groups and QR codes keep their proportions by default.
- Use **Multi** or Shift-click to select several objects. In **Properties**, group, align or distribute them. The gear opens controls for position, size, color, snapping, layers and moving between pages. Coordinates refer to the object center in displayed page points.
- Select a layer by name to reach a covered object. Lock a layer to prevent direct edits or hide it to omit it from the download.
- **Copy to other pages** preserves relative placement and scales the object proportionally.
- Save one signature or set of initials in the browser. The trash button forgets the reusable copy. Copies in documents and autosave remain.

</details>

<details>
<summary><strong>Keyboard shortcuts, touch controls and document tabs</strong></summary>

Use **Cmd** in place of **Ctrl** on macOS.

| Shortcut | Action |
| --- | --- |
| **Ctrl+K** / **Ctrl+F** | Find a tool / search the document |
| **Ctrl+O** / **Ctrl+S** | Open / download a PDF |
| **Ctrl+Z** / **Ctrl+Y** | Undo / redo |
| **Ctrl+A** / **Ctrl+D** | Select all visible objects / duplicate the selection |
| **Ctrl+C** / **Ctrl+X** / **Ctrl+V** | Copy / cut / paste with Folio’s internal clipboard |
| **Arrow keys** | Nudge the selection. Hold **Shift** for larger steps. With nothing selected, left and right turn pages. |
| **Esc** / **Delete** | Cancel a drag or deselect / remove the selection |

On phones, the bottom bar opens **Pages**, **Text**, **Capture**, **Properties** and **Tools**. Swipe the selected object's action bar for more options. In landscape, use the panel buttons in the toolbar.

Tap the book icon for **Reading mode** and the pencil to resume editing. Pinch to zoom, pan with two fingers or use the **Hand** tool with a mouse. In **Single** view at 100% zoom or below, swipe sideways on the background to turn pages. In **Continuous** and **Facing** views, select a page before editing it.

Use **+** beside the filename to open another tab. Click a filename to rename it or choose **Duplicate document** from the page panel. Tabs live in memory. Switching tabs turns off autosave to protect the single recovery slot. Download important work from each tab before leaving.

</details>

<details>
<summary><strong>Camera, gallery and scan quality</strong></summary>

Choose **Camera** for a live view or **Choose from gallery** to import photos. A batch can contain up to 12 images of 30 MB each. The scanner limits each image to 3,200 pixels on the longest side and 8 megapixels. Undo removes an appended batch.

| Setting | When to use it |
| --- | --- |
| **Document** | Loose sheets. Leave a small border around all four edges for detection. |
| **ID card** | Cards that need a consistent aspect ratio. |
| **Receipt** | Faint print that needs more contrast. |
| **Book spread** | Two facing pages. Folio splits the spread down the middle. Curved pages may still look curved. |
| **Flash** | **Off** is the default. **Stay on** lights the preview. **On capture** uses the flash or briefly turns on the torch for manual and automatic shots. Support varies by camera and browser. Stopping the camera resets flash to **Off**. |

Folio checks each gallery photo for an outline using edge contrast and background colors. If it cannot find one, a new photo keeps its full frame. On phones, gallery imports open in **Crop**. Drag the corners or tap **Detect edges** to retry.

In **Review scans**, swipe the filter strip. Try **Enhance** for colored documents, **No shadow** for uneven lighting or **Clear text** for soft print. Adjust **Strength** and tap **Compare** to inspect the unfiltered crop. Tap **Show filter** to return to the filtered preview. **Original** keeps the perspective correction without further color changes or JPEG compression. Use the magnifier to inspect small text. **Add scans** uses each page’s selected filter.

For sharper text, move closer, refocus and retake the photo. Supported cameras can use a [higher-resolution still](https://developer.mozilla.org/en-US/docs/Web/API/ImageCapture/takePhoto). Folio falls back to the video frame if the crops do not match. Sharpening cannot recover detail missing from the capture.

Camera filters estimate paper brightness from nearby light pixels and limit correction on saturated graphics. The approach draws on [Removing Shadows from Images of Documents](https://web.ece.ucsb.edu/~psen/Papers/ACCV16_RemovingShadows.pdf).

</details>

<details>
<summary><strong>Straighten existing pages, recognize text and search</strong></summary>

1. Open [Scan](design/pdf-scan-mobile.png) to straighten pages already in the PDF. All pages are selected by default. Choose **Current page** or enter a range. For a new photo, use **Camera or gallery**.
2. Tap **Preview changes**. Drag the [comparison divider](design/pdf-compare-mobile.png) to check the result before applying. **Filters** also offers whitening, shadow reduction, denoising, saturation and sharpening.
3. Run **OCR** after correcting perspective. It starts on the current page. Clear the page field to recognize all pages. Run it again if you change the perspective later.
4. Open **Search** to read results, follow outline destinations, visit session bookmarks or download source attachments. Downloaded attachments use a `.download` suffix.

**Scan** uses OpenCV to find page edges and correct perspective, with line-based deskew as a fallback. The page needs a visible outline or straight lines. **Scan** and **Filters** rasterize backgrounds. Added objects stay at their page coordinates, so check alignment after correction. Native annotations may become flat artwork.

OCR runs in the browser using bundled Tesseract.js language packs. It reads the underlying page and skips new editor objects. Check the results, especially on pages that already contain selectable text, where recognition can duplicate search hits. PDF output uses a hidden Helvetica layer with limited Latin coverage. Download text to preserve the recognized Unicode string. OCR can be undone.

</details>

<details>
<summary><strong>Merge, organize, crop and split pages</strong></summary>

- **Open** replaces the current session. Dropping files onto an open document starts **Merge**.
- **Merge** previews incoming pages. Deselect pages you want to skip and choose an insertion point. Drag a grip to move one page when all are selected. When only some are selected, dragging a selected page moves the selection together.
- **Organize** changes the open document. Select thumbnails and drag a grip or use the action buttons. Close the tool to undo or redo changes. Page numbers follow the order at the time you apply them.
- **Crop** sets margins as percentages of the displayed page. **Resize** fits the page proportionally. Cropping and covering text with an object are unsuitable for secure redaction.
- **Split** previews groups without changing the workspace. Enter `1-3; 4,6; 5` in **Ranges** to make three PDFs. Download one group or a ZIP containing all three. **Extract** accepts comma-separated page ranges.

</details>

<details>
<summary><strong>Formats, compression and PDF export</strong></summary>

| Format | What to expect |
| --- | --- |
| PDF | Open, merge, edit, print through the browser PDF viewer or download a copy. Protected input requires the correct password. |
| PNG, JPEG, WebP, TIFF, BMP | Import with **Open** or **Merge**. Export individual pages as images. WebP, TIFF and BMP imports use the Python processor. |
| SVG | Export only. |
| Word DOCX | Import places inline images on separate pages. Export as page images or extracted text. |
| Excel XLSX | Import reads cached cell values. Export uses detected tables or text lines. |
| PowerPoint PPTX | Import handles basic text, tables and pictures. Export creates one page image per slide. |
| TXT, HTML | Text extraction needs selectable text. HTML includes images. |

Office imports simplify complex layouts, fonts, charts and unsupported scripts. Legacy binary Office formats are unsupported.

**Convert** and **Compress** work on edited pages. JPEG compression rasterizes pages and flattens text and fields. Lossless compression recompresses PDF streams and removes document metadata. Compare file sizes before downloading because the output can grow. The working session remains editable.

**PDF output** embeds added artwork as transparent PNGs and adds a text layer for basic Latin text boxes. Reopening the PDF does not restore editable Folio layers. Comments appear as visible notes. New text fields are fillable PDF widgets. At non-right-angle rotations, the border rotates while the input area follows the surrounding rectangle.

**Protect** encrypts the downloaded copy. **Export** can remove document metadata, flatten annotations or rewrite a readable PDF with pikepdf. Repair cannot recover missing content or an unreadable file. Rebuilding pages may lose original forms, outlines, attachments or certificate validity. Keep the original.

</details>

<details>
<summary><strong>Automatic metadata and signed PDFs</strong></summary>

Open **Document info → PDF metadata**. Folio preserves existing title, author, subject and keywords when available. A blank title takes the output filename. Automatic metadata sets Folio as creator and producer and updates the modification date.

**Website URL** stores a custom Website property. A bare domain defaults to HTTPS. Folio saves the value without visiting the site or adding a clickable page link. Some readers hide custom properties.

Folio signatures are visual marks without certificate validation. Rewriting metadata can invalidate an existing certificate signature. Disable automatic metadata before downloading an unchanged signed original. Turning it off skips additions. **Export → Remove metadata** strips document-level properties from a separate copy and may leave other identifying content intact.

</details>

## File handling

| Location | What happens there |
| --- | --- |
| **Browser** | Basic editing, merging, splitting, reordering, camera filters and OCR run in the browser. Optional autosave keeps one session in IndexedDB. |
| **Application server** | Protected PDFs, Office imports, some image imports, conversion, compression, PDF scan correction, filters, cropping, resizing, encryption, repair and flattening send file data to the host running Folio. Supplied PDF passwords also reach that host. |
| **Downloaded copy** | Download saves a finished file independently of autosave. Editing can change original forms and signatures. |

**On a shared device**, turn off autosave or forget the session from the start screen. Recovery data can include unlocked PDF content, deleted pages, pre-crop material, artwork, signatures and undo history. Allow a moment for autosave to finish before closing. A reusable signature is stored separately and unencrypted in the browser profile. Delete it separately when finished.

<details>
<summary><strong>Hosting and processing limits</strong></summary>

Run the app from the repository root so the server can locate its Python environment. The [processing route](app/api/process/route.ts) passes file data and settings to a separate [Python process](process_pdf.py) through pipes. Folio uses no document database or external conversion service. Requests have a 150 MiB limit and the worker times out after two minutes. Large documents can exhaust memory earlier.

The editor retains source bytes, metadata, history and page elements to support undo across imports. Each page has a stable ID and one-based source index. Offscreen canvases release their pixel buffers outside the viewport margin.

Before hosting remotely, review [file handling and deployment safeguards](FILE_HANDLING.md), including authentication, process isolation and resource limits. Review dependency licenses, especially the AGPL and commercial options for PyMuPDF.

</details>

## Development

| Area | Source |
| --- | --- |
| Next.js workspace, history and persistence | [page.tsx](app/page.tsx) |
| Object creation, gestures and Konva transforms | [composer.tsx](app/composer.tsx) · [objects.tsx](app/objects.tsx) · [art.ts](app/art.ts) |
| PDF.js rendering and pdf-lib export | [engine.tsx](app/engine.tsx) |
| Camera, edge detection and filters | [capture.tsx](app/capture.tsx) · [edges.ts](app/edges.ts) · [scan-filter.ts](app/scan-filter.ts) |
| Native Android app | [Android project](android/README.md) · [Offline scanner](android/SCANNER.md) |

<details>
<summary><strong>Run the tests</strong></summary>

Start the web app on port 3111. In a second PowerShell window at the repository root, run the browser suite with Microsoft Edge installed.

```powershell
npm.cmd test
```

Playwright covers document workflows, signature placement on cropped and rotated pages, object operations, touch gestures, forms, autosave and PDF export. Use physical devices to check camera hardware and stylus behavior.

Run the focused checks as needed.

```powershell
.venv/Scripts/python.exe backend_test.py
.venv/Scripts/python.exe formats_test.py
.venv/Scripts/python.exe filters_test.py
.venv/Scripts/python.exe edges_test.py
node edges.test.mjs
node mobile.test.mjs
node live-edges.test.mjs
node gallery-edges.test.mjs
node flash.test.mjs
node scan-filters.test.mjs
node scan-pages.test.mjs
node metadata.test.mjs
node xfa.test.mjs
```

</details>

[Design and test report](design/README.md) · [Product research](PRODUCTS.md) · [Technical comparison](STACK.md) · [Roadmap](ROADMAP.md) · [PNG logo](public/folio-512.png)
