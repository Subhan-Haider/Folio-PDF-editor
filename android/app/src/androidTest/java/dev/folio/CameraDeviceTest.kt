package dev.folio

import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Rule
import org.junit.Test

class CameraDeviceTest {
    @get:Rule val ui=createAndroidComposeRule<MainActivity>()

    @Test fun captureAndInsert()=with(ui){
        val instrumentation=InstrumentationRegistry.getInstrumentation()
        instrumentation.uiAutomation.grantRuntimePermission("dev.folio",android.Manifest.permission.CAMERA)
        onNodeWithText("+ Blank page").performClick()
        onNodeWithText("Scan").performScrollTo().performClick()
        waitUntil(30000){
            onAllNodes(hasContentDescription("Capture") and isEnabled()).fetchSemanticsNodes().isNotEmpty()
        }
        onNodeWithContentDescription("Capture").performClick()
        waitUntil(30000){onAllNodesWithText("Review  1/1").fetchSemanticsNodes().isNotEmpty()}
        onNodeWithText("Done").performClick()
        waitUntil(12000){onAllNodesWithText("2").fetchSemanticsNodes().isNotEmpty() || onAllNodesWithText("OK").fetchSemanticsNodes().isNotEmpty()}
        onNodeWithText("2").assertExists()
        onNodeWithContentDescription("Undo").performClick()
        onNodeWithText("2").assertDoesNotExist()
    }
}

