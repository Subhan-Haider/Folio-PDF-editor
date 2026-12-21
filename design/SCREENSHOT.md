# Review of the supplied Folio screenshot

The user-supplied capture shows one square 1200 × 1200 pt page in a 1904 × 922 window. The page is roughly 630 px wide in a 1444 px central region. Its current height is already close to the available vertical space. Enlarging only to fill the width would hide much of the drawing below the fold. The artwork is document content, independent of the app brand. The file and artwork are excluded from the repository.

|Observation|Decision and rationale|
|---|---|
|Header, thirteen task buttons and editing controls occupy roughly 164 px vertically.|Keep the direct task shortcuts for repeat work, group related commands with dividers, and let Edit collapse the editing row. Arrow navigation gives the task group one Tab stop, following the [WAI toolbar pattern](https://www.w3.org/WAI/ARIA/apg/patterns/toolbar/).|
|Edit and Split are both violet. A still image cannot establish which one is hovered.|Use a neutral hover, underline the expanded Edit control and expose its expanded state to assistive software. See [WCAG use of color](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html).|
|Search could mean finding words or finding a command.|Use Find tools for actions and provide a distinct Find in document tooltip for page search. Keep Ctrl+K and Ctrl+F separate.|
|The visible page has little vertical slack and broad horizontal margins.|Provide separate Fit page and Fit width actions, keep exact zoom controls, and let the user collapse either panel. Preserve a stable default canvas width for editing.|
|The Move up icon points left. The document size label describes an internal storage concept.|Use an upward arrow and identify source data explicitly. The stored source may include pages removed from the visible document. Actual output sizes are available after processing.|
|Properties shows page actions even when editing an object.|Prioritize object controls and identify the selected object in the panel heading. Retain page controls further down the panel. This applies the task relevance principle in [Microsoft Fluent toolbar guidance](https://fluent2.microsoft.design/components/web/react/core/toolbar/usage).|
|The left page selection already uses a border, fill and numbered badge.|Keep these redundant cues. Add current-page semantics and keyboard access.|
|The capture provides no evidence about touch usability or screen reader behavior.|Test narrow screens separately using a synthetic PDF, keyboard navigation, touch events and accessibility tree checks. Physical-device and assistive technology verification remain open.|

This is a heuristic review, not a user study. No competitor received the document or the screenshot.
