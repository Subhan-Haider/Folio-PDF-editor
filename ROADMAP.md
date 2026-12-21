# Folio implementation plan and audit

The starting workspace has a Next App Router client, React history snapshots keyed by page ID and one-based source index, PDF.js worker, DOM handles with Konva transforms, pdf-lib writer, IndexedDB opt-in recovery, and a Next route spawning Python on pipes. See PRODUCTS.md for product research. Entries below describe intended milestones and baseline coverage. A target is not a release claim.

## Feature inventory

All proposed operations use conventional deterministic libraries or traditional OCR. S, M, L and XL indicate relative engineering scope. P0 is foundational, P1 the next usability increment, P2 specialist features. "Local" means browser only. Server means the same-origin processor.

|Workflow and interaction|Baseline and planned implementation|Preview and verification|Risk or constraint|Priority|
|---|---|---|---|---|
|Open, create, duplicate, import, save, print, rename, recent files and tabs|Open, blank, save as, print, single recovery slot exist. Add session names and separate tab histories with explicit local persistence|Active tab title, restore and switch tests|Stored signatures and deleted pages remain recoverable|P1 L|
|Read, pan, zoom, fullscreen, thumbnail drag|Single page and zoom exist. Add continuous and facing views, PDF.js near-viewport canvas recycling|Navigate by page ID and inspect memory on long files|Avoid concurrent use of a canvas and stale page renders|P0 M|
|Find text and navigate|Add local PDF.js text extraction, native outline, attachments, bookmarks and OCR results|Filter results and jump to page, verify reordered pages|Untrusted filenames, broken destinations, no execution|P0 M|
|Move, resize, rotate, group, duplicate, delete, align, lock, hide, opacity, layer ordering, clipboard, undo|Existing object engine and pointer capture. Extend rather than replace|Live handles, compare rendered export at four angles|Coordinate drift, stale selection on duplicate pages|P0 L|
|Text, image, logo, link, annotation|Existing image, text, comment, highlight, arrow, QR, shape, stamp. Add font controls, underline, strike, ink, link and callout|Regenerate artwork and local PDF link annotations|URL scheme allowlist, existing text needs font mapping|P1 L|
|Edit original text or replace matches|Inspect font and glyph boxes, explicit removal and replacement in isolated server copy|Diff before and after, verify text extraction|Ligatures, hidden text and complex scripts. Never imply general reflow|P2 XL|
|Visual signatures|Existing draw, type, upload, remove background, initials, date, move page. Add optional vault and repeated placement|Local preview, explicit reuse consent|Never silently store signatures|P1 M|
|Merge, split, extract, reorder, blank, duplicate, rotate, reverse, crop, resize|Existing dnd-kit, pdf-lib and server geometry. Add bookmark splits and duplicate fingerprint candidates|Preview groups, ZIP and reopen. Confirm suspected duplicates|Matching page pixels can hide different form values|P1 M|
|Conversion|Existing PDF, JPG, PNG, DOCX, XLSX, PPTX, TXT, HTML. Add Pillow WebP/BMP/TIFF and PyMuPDF SVG output|Reopen byte streams, sandbox previews|Office fidelity limited, decompression limits, active SVG|P1 M|
|Compression and repair|Existing lossless stream rewrite and JPEG pages. Investigate selective image transcoding and font subsetting on server|Actual byte count and raster comparison|Never discard text for an unnamed optimization|P1 L|
|Camera, batch, ID, receipt, book|Add browser camera, file fallback, draggable corners and projective mapping. Existing OpenCV contour detection and deskew|Show capture, recrop and append pages as one undo step|HTTPS, permissions, stop tracks, glare, curved paper|P0 L|
|Filters|Existing grayscale, binary, inversion, brightness, contrast, sharpen. Extend with OpenCV denoise, saturation and background division|Before/after, low-resolution slider previews|Rasterization warning, text preservation|P1 M|
|OCR|Render selected pages at bounded resolution, local Tesseract worker and language packs. Store words in unrotated page coordinates, embed invisible text on save|Read, copy, find, TXT and reopen PDF.js text|Imperfect recognition, duplicate text, unsupported glyphs|P0 L|
|Forms|Existing text widget and server flatten. Add checkbox, radio, dropdown, dates, validation, tab order and signature fields|Widget interactions and cross-reader test|Existing AcroForm tree may not survive page copying. No embedded JS|P2 XL|
|Privacy, password, permissions|Current unlock and encrypted export with pikepdf. Enforce request and process budgets, validate types, add granular permissions|Reopen with correct and wrong password|Permissions depend on reader. No public service without sandbox|P0 L|
|Redaction|Proposed separate sanitized output. Rebuild pages from approved opaque masked pixels excluding source objects, metadata, text and attachments|Require inspection of decoded image streams and extracted content before release|Destructive, loses vectors. Never use cosmetic rectangles|P2 XL|
|Certificates|Investigate pyHanko signing and verification with local key provider, timestamps, trust policy|Independent validator and tamper fixtures|Trust chains, revocation and key isolation|P2 XL|
|Numbering and composition|Existing page numbers, watermark, custom size. Add headers, footers, Bates, overlays, booklet and N-up via page transforms|Sheet imposition proof, verify duplex order|Clipping, printer margins, source forms|P1 L|
|Inspection and accessibility|PDF.js metadata, layers and outline, PyMuPDF fonts, QR reading via OpenCV, units and comparison via registered rendering|Read-only report, diff overlays and calibrated distance|No compliance claim, untrusted QR destinations|P1 L|
|Archiving and color|Investigate Ghostscript ICC conversion and veraPDF validation, tagged reading-order checks|Validate PDF/A profile and PDF/UA manually plus machine tests|Font licenses, tagging and color management|P2 XL|
|Batch and deployment|Reuse workers with cancellation, isolated conversion jobs, bounded storage, CI and physical device coverage|Progress per page and replayable regression suite|Rate limits, temporary files, tenant authorization|P2 L|

## Architecture and order

1. Stabilize source identity, verify byte limits, constrain worker lifetimes and preserve the current export and history invariants.
2. Add local OCR, navigation, camera ingestion, format coverage. Test each independently and combined with existing transforms.
3. Expand inspection, annotation and document management. Retain one selection and undo chain per document. Separate transient drafts from committed edits.
4. Require adversarial fixtures, reader compatibility and independent verification before offering archival, signing, redaction or public hosting.

[PDF.js memory guidance](https://github.com/mozilla/pdf.js/wiki/Frequently-Asked-Questions) informs lazy rendering. [Tesseract.js worker options](https://github.com/naptha/tesseract.js/blob/master/docs/api.md) and [local hosting](https://github.com/naptha/tesseract.js/blob/master/docs/local-installation.md) inform OCR. [pdf-lib document operations](https://pdf-lib.js.org/docs/api/classes/pdfdocument) inform page export.

## Milestone record

|Increment|Implemented and checked|Outstanding work|
|---|---|---|
|Camera and import|Simulated live camera, shutdown, corner correction, batch book split and PDF reopening in capture.test.mjs|Physical Android and iOS cameras, reflective cards, curved books|
|OCR and reading|English image-only fixture, searchable output after crop, tab isolation, cross-page signature copying, session bookmarks, search, attachment listing and 120-page canvas release in reader.test.mjs and long.test.mjs|Language-specific accuracy benchmarks, full Unicode font embedding, outline export and multi-session persistence|
|Formats, filters and handling|UI imports and downloads, filter processing, range invalidation, processor limits and HTTP errors in formats.test.mjs, formats_test.py and filters_test.py|Low-resolution continuous slider preview, large hostile workload isolation and actual deployment|
|Annotation editing|Added text styles, underline, strikeout and freehand artwork. Interactive Edge check exported and reopened a PDF with the four objects|Native annotation dictionaries, lossless rich text and accessible reading order|

The first increments resolve the single-view and camera gaps. The OCR export fast path now accounts for recognized words, and background transforms exclude the old hidden text before applying updated word coordinates. Next prioritize existing PDF text inspection and replacement, extended forms and typed annotations. Keep secure redaction and signing gated on independent artifact validation. No public service was deployed.

