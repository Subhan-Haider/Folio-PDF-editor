package dev.folio

import org.junit.Test
import org.junit.Assert.assertEquals

class MarkTest {
    @Test fun turnPreservesSizeAndOffsets() {
        val before=Mark("Text", x=.25f, y=.125f, w=.3f, angle=15f, text="Initials")
        val turned=rotateMarks(listOf(before))
        assertEquals(before.copy(x=.875f,y=.25f,angle=105f),turned.single())
        assertEquals(before.copy(angle=375f),rotateMarks(rotateMarks(rotateMarks(turned))).single())
    }
}
