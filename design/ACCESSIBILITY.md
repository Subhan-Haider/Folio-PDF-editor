# Folio accessibility and responsive design review

## Scope and decision

Target [WCAG 2.2 Level AA](https://www.w3.org/TR/WCAG22/) for the editor interface. Treat source PDF accessibility and tagged output as separate deliverables. A canvas rendering alone conveys no document structure. This is a development audit of the existing interface before redesign, not a conformance claim.

I used Playwright with Microsoft Edge at localhost:3111, a blank PDF and an in-memory PDF containing the text “Accessible test”. I inspected accessibility snapshots, focus after closing a dialog, computed styles, control dimensions, and scroll bounds. These checks do not cover assistive technology speech output, physical devices or every document type.

## Observations and priorities

| Priority | Evidence | Change and acceptance test |
|---|---|---|
| P0 | The rendered text PDF appeared only as an empty article in the accessibility tree. | Add a named document region, named page sections and a keyboard-reachable text view using PDF.js text content and available structure. Use OCR text for image-only pages on request. Include overlay text and user-provided image descriptions. Expose only one spoken copy. Verify page changes, reading order and search navigation with a screen reader. Flag uncertain reading order. |
| P0 | The Convert dialog had a heading but no accessible dialog name. Escape moved focus to the body. | Use aria-labelledby on each dialog, retain the launching element, and restore focus on cancel, Escape and success. If the launcher disappears, focus the relevant page or newly added object. Confirm Tab and Shift+Tab stay inside the dialog and sticky controls never hide focus. |
| P0 | Insert uses an opacity-zero select. Its label had no focus outline or shadow. | Keep the native select and use a visible focus-within or focus-visible treatment on its container. Verify Tab, arrow selection, Enter, Escape and Windows forced colors. Cover View similarly. Scope editor shortcuts away from inputs, selects and dialogs. |
| P0 | Multiple page movement uses grips. Desktop showed one 23 × 30 CSS pixel grip and no Move down action in the single-page state. | Supply Move before page, Move to end and individual step controls for selected pages. Offer non-drag corner positioning, object placement, size and angle inputs. Keep keyboard sorting and announce the resulting position. Verify every task with single taps and no drag. |
| P1 | The initial desktop snapshot contained no aria-pressed controls. The selected page appeared as button “1”. At 390 and 320 px there were no status roles in the initial workspace. | Give modes pressed states, sidebar toggles expanded states and controlled IDs. Name each thumbnail “Page N”, indicate the current page, distinguish selection from navigation, and name each grip. Expose a persistent polite status region for save, load and processing outcomes, including on mobile. Avoid announcing pointer movement. |
| P1 | Organize page captions measured #687487 on #eef1f6, 4.18:1. White on the primary blue measured 5.17:1. | Darken muted small text on tinted surfaces to at least 4.5:1. Verify all themes, selected states, errors and hover. Require 3:1 for essential control boundaries, focus indicators and selection handles against adjacent colors. Provide a checkmark or text alongside color. |
| P1 | A 320 px viewport had a 58 × 22 rename button. Checkbox boxes measured 13 × 13 on desktop. | Prefer 44 × 44 touch areas and at least 24 × 24 CSS pixels for pointer targets. Measure effective labels, spacing and exceptions before reporting a WCAG failure. Keep small icons inside larger controls. |
| P1 | Two horizontal command rows hide tools beyond the visible area on tablets and phones. | Use visible named overflow menus grouped by task, with a compact action row for primary controls. Retain keyboard discovery, current selection and focus when switching layout. Use a bottom sheet for secondary settings on phones. |
| P2 | Search, OCR and properties compete with the long toolbar for tab stops. | Add skip links to the document, page navigation and selected-object settings. If implementing a composite toolbar, use roving tabindex and arrow navigation per APG. Keep native text, select and range behavior. Honor reduced motion and browser zoom. |

## Measured reflow baseline

Widths are CSS pixels. The first two numerical columns describe the content width required by the command rows. The surrounding page itself stayed within the viewport in each run.

| Viewport | Tools | Editing row | Document area width |
|---|---:|---:|---:|
| 1440 × 900 | 1440 | 1440 | 982 |
| 1024 × 900 | 1193 | 1032 | 566 |
| 768 × 740 | 1193 | 1032 | 603 |
| 390 × 740 | 1065 | 516 | 390 |
| 320 × 740 | 1065 | 516 | 320 |

At 320 × 620 the Convert, Protect, Organize, Merge, Filters and Export dialogs each had a 286 px inner width with matching scroll width. Filters required 780 px of vertical content in a 593 px viewport. Preserve vertical scrolling, make the action area reachable with the virtual keyboard open, and verify comparison results after processing. Two-dimensional document surfaces may need panning. Surrounding command groups should reflow independently.

## Release checks

1. **Automated per change.** Generate a text PDF, a scanned sheet and a mixed-size rotated document. At 320, 390, 768, 1024 and 1440 px inspect landmarks, names, roles and state. Check keyboard-only open, page navigation, text insertion, selection, property edits, split, merge and export. Assert focus restoration, visible focus rectangles, no document-level overflow, reachable dialog footers and retained edits after resize. Capture both themes and compare screenshots.
2. **Manual keyboard and zoom.** Test 200% text scaling, 400% browser zoom from 1280 px, landscape phone height, Windows high contrast, reduced motion and long filenames. Check that Tab never enters hidden panes, that Page Up/Down and arrow keys respect control focus, and that Escape cancels only the active interaction.
3. **Assistive technology.** Run NVDA with Edge or Firefox, VoiceOver with Safari on iOS and macOS, and TalkBack with Chrome on Android. Read a tagged PDF, a two-column file and an OCR scan. Verify page names, rotor landmarks, field names, error association, progress, object order and a single announcement on completion.
4. **Pointer and device.** Use a real pen, finger and mouse. Test grip alternatives, handles at page boundaries, pinch and single-tap zoom alternatives, virtual keyboard, denied camera access and orientation changes during capture. Confirm browser zoom remains available outside the canvas.
5. **Export and regression.** Reopen PDFs, compare page order and coordinates, and inspect reading order, text extraction, tags, form labels and annotation semantics separately. Keep any loss of semantic structure visible before exporting. Treat missing focus, data loss and inaccessible essential actions as release blockers.

## Design references

- [W3C modal dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) for naming, focus containment, Escape and return focus.
- [W3C toolbar pattern](https://www.w3.org/WAI/ARIA/apg/patterns/toolbar/) for arrow navigation and composite focus management.
- [Understanding dragging movements](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html) for single-pointer alternatives in addition to keyboard actions.
- [Understanding target size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) for sizing, spacing and exceptions.
- [Understanding reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html) for the 320 CSS pixel benchmark and inherently two-dimensional content.
