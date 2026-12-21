# Productivity editor patterns for Folio

Folio needs two kinds of precision. Readers need to find a page quickly. Editors need to see exactly what will appear on that page. Keep navigation stable and let the selection determine which settings appear.

## Evidence and tradeoffs

The links below point to official documentation. Canva's developer guidance describes embedded apps. The other vendors describe multiple desktop, web and mobile editions. The last column is a design judgment about transferring a pattern to Folio. No usability benchmark, assistive technology audit or feature parity across editions is implied.

| Product | Toolbar, sidebars and context | Drag and visual feedback | Mobile and accessibility | Strength and risk for a PDF workspace |
|---|---|---|---|---|
| Canva | [App layout](https://www.canva.dev/docs/apps/design-guidelines/layout/) keeps creation controls close to the design surface. Group related actions in a narrow panel. | [Drag and drop](https://www.canva.dev/docs/apps/design-guidelines/drag-drop/) provides spatial placement from the panel. Offer a click action that inserts into the visible page when dragging is inconvenient. | [Mobile layout](https://www.canva.dev/docs/apps/design-guidelines/mobile/) and [accessible controls](https://www.canva.dev/docs/apps/design-guidelines/accessibility/) guide apps across sizes and input methods. | An asset gallery makes insertion easy to learn. A drawer covering the target page can obstruct placement. Close it after insertion and reveal handles. |
| Microsoft Word | [Ribbon groups](https://support.microsoft.com/en-us/word/customize-the-ribbon-in-word) organize a broad command set. The [selection pane](https://support.microsoft.com/en-us/accessibility/word/use-a-screen-reader-to-select-and-read-text-boxes-and-images-in-word) gives users another route to objects. | [Picture and shape sizing](https://support.microsoft.com/en-us/word/change-the-size-of-a-picture-shape-text-box-or-wordart-in-word) combines handles with dimensions under contextual formatting. A selected object supplies the visual reference. | [Mobile ribbon](https://support.microsoft.com/en-us/word/show-or-hide-the-ribbon-in-word-for-mobile-devices) can be hidden to recover space. Named objects support screen reader selection. | Numeric controls enable reproducible edits. Several simultaneous command rows take height away from portrait documents. |
| Google Docs | [Zoom and view controls](https://support.google.com/docs/answer/99753?hl=en-GB) separate document presentation from content. [Editor navigation](https://support.google.com/accessibility/answer/1632201?hl=en) covers menu and document access. | [Drawing operations](https://support.google.com/docs/answer/6058689?hl=en) support keyboard interaction. [Mobile crop](https://support.google.com/docs/answer/4600160?co=GENIE.Platform%3DAndroid) exposes image boundaries during adjustment. | Android provides direct crop controls. [Screen reader support](https://support.google.com/docs/answer/6282736?hl=en-GB) warrants a predictable route through tools, panels and document. | A quiet toolbar suits reading. Commands hidden in menus need searchable names and shortcuts. Preserve fixed PDF geometry when zoom changes. |
| Figma | [Design file layout](https://help.figma.com/hc/en-us/articles/15297425105303-Explore-design-files) separates the tool palette and layers from the [properties sidebar](https://help.figma.com/hc/en-us/articles/360039832014-Design-prototype-and-explore-layer-properties-in-the-right-sidebar). | Canvas selection and layer properties provide two views of geometry. [Inspection](https://help.figma.com/hc/en-us/articles/22012921621015-Guide-to-inspecting) offers a useful model for checking placement after a drag. | [Mobile viewing and mirroring](https://help.figma.com/hc/en-us/articles/1500007537281-Guide-to-the-Figma-mobile-app) support review. Keep a keyboard-accessible object list in Folio. These sources do not establish full accessible mobile editing. | Layers help users find obscured marks. A permanent inspector can squeeze the PDF or make touch handles overlap. |

## Proposed responsive layout

These are design targets, independent of the current implementation.

| Available width | Workspace | Selection behavior |
|---|---|---|
| At least 1200 CSS pixels | 56 px file bar, 44 px editing strip, 208 px navigation, flexible page, 280 px inspector. Keep Undo, Redo and Download fixed. | Select a mark to show its properties. Keep the page position fixed. Offer duplicate, lock and delete near the selection. Flip the control group below the mark if space is tight. |
| 760–1199 px | Keep either navigation or inspector docked. Retain the last active panel across rotation. Put occasional tools in a labeled More menu. | Show quick actions in the editing strip. On panel changes anchor the selected mark at the same viewport position where possible. |
| Below 760 px | Compact file bar and bottom bar for Pages, Edit, Sign, Scan and More. Show one expandable sheet with safe-area padding. | Selecting a mark replaces bottom actions with relevant options. Shrink the sheet before dragging. Preserve page number, zoom and pending edits on dismissal. |

## Visual system

- Use Inter at 14 px for controls, 16 px for touch inputs, 18 px semibold for panel titles and tabular numbers for dimensions. Align icons on an 18 px grid with labels where meanings are ambiguous.
- Keep paper white on a pale gray desk (#EFF2F6). Use dark navy (#17263B) for text, slate (#536174) for secondary labels and blue (#2356C6) for primary actions. Dark mode changes the desk and panels while retaining printed colors.
- Use 4 px spacing increments, 8 px control corners and one subtle paper shadow. Reserve heavy elevation for temporary panels. Pair destructive actions with text. Give selections an outline and checkmark.
- Aim for 44 px touch targets, 2 px visible keyboard focus and a keyboard-accessible equivalent for dragging. Follow [WCAG 2.2 dragging movements](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html) and [focus visibility](https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html). Verify contrast in each theme. Support reduced motion.

## Interaction checks for the next prototype

1. Open a 30-page file at 390 px. Reach page 23, close navigation, sign and change orientation. Check that the signature remains on page 23.
2. Use only a keyboard to select a covered object, adjust its width and reorder its page. Announce the final position and restore focus after closing the panel.
3. Resize an object at 200% zoom. Update the displayed dimensions during movement, commit one undo step on release and restore the initial box on Escape.
4. Adjust image contrast twice in quick succession. Discard stale preview results. Show the selected page range, actual processing state and an original/result switch before committing.
5. Reopen the exported file and compare object bounds. Check that preview chrome, handles, guides and controls do not appear on paper.

