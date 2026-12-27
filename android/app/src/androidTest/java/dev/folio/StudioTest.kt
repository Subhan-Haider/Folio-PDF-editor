package dev.folio

import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import org.junit.Rule
import org.junit.Test

class StudioTest {
    @get:Rule val studio = createAndroidComposeRule<MainActivity>()

    @Test fun organizeAndSave() = with(studio) {
        onNodeWithText("+ Blank page").performClick()
        onNodeWithText("Pages").performClick()
        onNodeWithText("Duplicate").performScrollTo().performClick()
        onNodeWithText("2").assertExists()
        onNodeWithContentDescription("Undo").performClick()
        onNodeWithText("2").assertDoesNotExist()
        onNodeWithContentDescription("Redo").performClick()
        onNodeWithText("2").assertExists()
        onNodeWithText("Save PDF").performClick()
        waitUntil(15000) { onAllNodesWithText("Save copy").fetchSemanticsNodes().isNotEmpty() }
    }
}
