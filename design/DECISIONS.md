# Workspace design decision

## Evidence and existing interface

In Edge at 1180 × 760 I inspected the public entry screens of [iLovePDF](https://www.ilovepdf.com/edit-pdf), [PDF24](https://tools.pdf24.org/en/edit-pdf), [Sejda](https://www.sejda.com/pdf-editor) and the local app. No files were submitted to other services. iLovePDF places a strong red chooser under a short task heading. PDF24 makes the entire drop region obvious but mixes service notices into the chooser. Sejda offers a blank document near upload, with other tools in the header. Folio duplicated the open control and displayed a disabled download on an empty canvas. Its two editing rows were difficult to discover on narrow screens. These observations concern entry pages. See COMPETITORS.md and PRODUCTIVITY.md for sourced interface comparisons.

[Acrobat's workspace](https://helpx.adobe.com/acrobat/desktop/get-started/learn-the-basics/overview.html) informed the separation of document tasks and direct editing. The [WAI dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) and [WCAG guidance on dragging](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html) guide keyboard access and alternatives. No design was approved externally.

## Three concepts before implementation

|Proposal|Desktop sketch|Mobile sketch|Usability and clarity|Scale and accessibility|Effort|
|---|---|---|---|---|---|
|A • Professional|File menu, complete ribbon, thumbnail tree, canvas, inspector, bottom status|Paged tool ribbon above canvas|Expert shortcuts and high discoverability, dense on a laptop|Scales to specialists, long keyboard traversal|High|
|B • Minimal|Single large drop target and three start actions, document bar, compact tools, optional panels|One chooser, stacked start actions and persistent navigation|Clearest first use, lower discovery of uncommon functions|Command search scales well, visible labels and short focus path|Medium|
|C • Capture|Filmstrip of photos alongside large review and edge handles|Camera first, capture tray and bottom correction sheet|Strong for paper workflows, slow for existing PDFs|Touch-friendly, needs accessible corner alternatives|High|

Choose B for entry, A's persistent editing and document navigation after opening, and C's quick capture and mobile sheets. Preserve the existing React session, dialogs, PDF renderer, object handlers and export engine. Keep staged confirmation for expensive transforms and live feedback for lightweight interactions. Searchable commands should expose uncommon actions without a new route.

## Workflow specification

|Intent|Primary control and feedback|Commit and recovery|
|---|---|---|
|Open, new, capture, combine|One chooser, keyboard hint, drop feedback and secondary actions|Choose local files, cancel picker or review camera batch|
|Merge, split, organize|Source selection, page groups, grids with grips and selected outlines|Merge or download chosen groups, undo page changes|
|Edit, draw, sign, forms|Direct selection, properties, bounds and floating toolbar|Insert, Escape to dismiss, undo or adjust on canvas|
|Scan, crop, enhance|Corner review, numeric margins, comparison of generated output|Preview then apply or close|
|Convert, compress, protect, export|Range, format or password, output size and supported previews|Download separate copy, preserve the session|
|OCR and navigation|Page range, language, progress and searchable results|Copy, export or undo OCR layer|

## Visual contract

Use Inter Variable with 12/14/16 px labels and body, 20 px dialog titles and a responsive display heading. Base spacing is 4 px, with 8–12 px control gaps and 20–32 px panel insets. Violet is the primary interactive color. Blue, amber and green distinguish creation, capture and merging. Neutral high-contrast text and borders carry hierarchy in both themes. Lucide icons use a consistent stroke. Round controls at 8–12 px and containers at 16–24 px. Reserve shadows for raised surfaces. Tooltips supplement text. Use active tint plus labels, real disabled states, focus rings, reduced motion, modal dismissal and explicit busy feedback. Keep progress tied to real work. Favor user confirmation before replacing documents and immediate undo for reversible changes.
