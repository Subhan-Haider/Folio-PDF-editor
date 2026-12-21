# Folio workspace redesign

Start with the [review of the supplied square-page screenshot](SCREENSHOT.md) and [three concepts, recommendation and design specification](DECISIONS.md). The research matrix covers [10 PDF editors and scanners](COMPETITORS.md) and [4 productivity applications](PRODUCTIVITY.md). The [accessibility review](ACCESSIBILITY.md) documents the baseline and acceptance criteria.

## Actual interface captures

These are Edge screenshots of the local build. The four-page annual report is an in-memory test fixture generated in studio.test.mjs. It is never loaded on application startup.

| Layout | Start | Workspace |
|---|---|---|
| Desktop, 1440 × 944 | [Start](home-desktop.png) | [Light](editor-desktop.png) · [Dark](dark-desktop.png) |
| Tablet, 820 × 1080 | [Start](home-tablet.png) | [Editor](editor-tablet.png) |
| Phone, 390 × 844 | [Start](home-mobile.png) | [Editor](editor-mobile.png) |

## Controls

Use Ctrl+K to find actions and star favorites. Favorites use browser storage and recent actions stay in memory. Ctrl+F finds document text. In the document toolbar, use Left, Right, Home and End to move between actions. Edit toggles the second row. Right-click an object to show its contextual properties. The page sidebar offers search, bookmarks and layers. The footer separates fit-width and fit-page zoom.

On phones, use the bottom dock for pages, text, camera, properties and commands. Swipe horizontally on the page background in Single view with Select active and zoom at or below 100%. Swipe is disabled on objects and handles to preserve editing. Pinch zoom and Hand panning remain available.

Organize → Crop provides corner handles and numeric percentages. The Filters preview runs the local processor after a short delay on the first selected page. Preview changes processes the full range before Apply changes. Move the comparison slider to inspect the original and result. Scan and compression comparisons use the same control.

## Verification

The Next production build and the complete 12-script npm test suite passed on Windows in Edge. Run the app on port 3111 and use npm.cmd test. studio.test.mjs regenerates these screenshots.

| Check | Observed result |
|---|---|
| layout.test.mjs | No document-level horizontal overflow at widths 320, 390, 768, 1024 and 1440. Tested accessible PDF text, arrow page navigation and keyboard interaction with navigator, signature and camera dialogs. |
| navigation.test.mjs | Tested the 1904 × 922 square-page case, toolbar navigation, focus return from Export, fitting within both dimensions and a 390 px touch swipe. |
| studio.test.mjs | Verified Ctrl+K, favorites, Enter to open conversion and Escape to close across three viewport sizes. |
| compare.test.mjs | Dragged a crop corner, checked the numeric value, applied crop and verified a brightness change by inspecting rendered pixels. |
| Existing workflow tests | Verified page operations, merge and split, mixed sizes, password workflows, OCR, conversion, camera simulation, touch editing, zoom, session restoration and PDF export. The largest signature center difference in the final run was under 0.6 screen pixels. |

## Remaining work

- Test on physical phones, tablets and styluses and with NVDA and VoiceOver. Keyboard and accessibility-tree checks do not establish WCAG conformance.
- Check complex reading order and image descriptions. The active page exposes extracted PDF or OCR text. Tagged PDF output is a separate project.
- Compact screens still scroll some toolbar groups horizontally. More exposes a searchable subset. Extend it to individual Insert items and provide more non-drag batch ordering controls.
- Evaluate performance with real high-resolution photo batches. Only the first selected page receives automatic filter updates.
- Validate remote deployment, permissions and browser differences independently. This review used a local development server.
