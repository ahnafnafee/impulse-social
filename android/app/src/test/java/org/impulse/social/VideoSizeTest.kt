package org.impulse.social

import org.junit.Assert.*
import org.junit.Test

class VideoSizeTest {
    @Test fun acceptsOnlyBoundedVideoDimensions() {
        assertEquals(VideoSize(1920, 1080), VideoSize.parse("video:1920:1080"))
        for (message in listOf("playing", "video:off", "video:-1:2", "video:1:0",
                "video:640:360:4", "video:99999999:4", "video:1:20000")) {
            assertNull(VideoSize.parse(message))
        }
    }

    @Test fun keepsPortraitAndLandscapeRatiosWithinPipLimits() {
        assertEquals(16.0 / 9, VideoSize(1920, 1080).ratio, .001)
        assertEquals(9.0 / 16, VideoSize(720, 1280).ratio, .001)
        assertEquals(2.39, VideoSize(4800, 600).ratio, .001)
        assertEquals(1.0 / 2.39, VideoSize(600, 4800).ratio, .001)
    }
}
