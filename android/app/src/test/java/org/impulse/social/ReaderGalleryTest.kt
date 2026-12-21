package org.impulse.social

import org.junit.Assert.*
import org.junit.Test

class ReaderGalleryTest {
    @Test fun zoomPreservesFocusAndConstrainPanningToTheImageBounds() {
        assertEquals(-100f, galleryOffset(0f, 100f, 2f, 800f, 400), 0f)
        assertEquals(200f, galleryOffset(350f, 0f, 1f, 800f, 400), 0f)
        assertEquals(-200f, galleryOffset(-350f, 0f, 1f, 800f, 400), 0f)
        assertEquals(0f, galleryOffset(30f, 200f, .5f, 320f, 400), 0f)
    }

    @Test fun onlyLongDragsOrDeliberateHorizontalFlingsTurnPages() {
        assertTrue(gallerySwipe(-250f, 1000, 0f, 2f))
        assertTrue(gallerySwipe(40f, 1000, 1200f, 2f))
        assertFalse(gallerySwipe(40f, 1000, -1200f, 2f))
        assertFalse(gallerySwipe(8f, 1000, 1200f, 2f))
        assertFalse(gallerySwipe(-170f, 1000, -280f, 2f))
        assertFalse(gallerySwipe(10f, 0, 0f, 2f))
    }
}
