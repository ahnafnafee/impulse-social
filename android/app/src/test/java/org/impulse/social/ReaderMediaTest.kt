package org.impulse.social

import org.junit.Assert.*
import org.junit.Test

class ReaderMediaTest {
    @Test fun signedPreviewsStayOnEachSitesKnownImageHosts() {
        val hosts = mapOf(
            "Reddit" to listOf("i.redd.it", "preview.redd.it", "external-preview.redd.it"),
            "YouTube" to listOf("i.ytimg.com", "i3.ytimg.com"),
            "Instagram" to listOf("scontent.cdninstagram.com", "scontent.fbcdn.net"),
            "Threads" to listOf("scontent.cdninstagram.com", "scontent.fbcdn.net"),
            "Facebook" to listOf("scontent.xx.fbcdn.net"),
            "Pinterest" to listOf("i.pinimg.com"),
            "TikTok" to listOf("p16.tiktokcdn.com", "p16.tiktokcdn-us.com", "p16.tiktokcdn-eu.com"),
            "Tumblr" to listOf("64.media.tumblr.com", "media.tumblr.com")
        )
        for ((site, domains) in hosts) for (domain in domains) {
            val url = "https://$domain/abc.jpg?width=600&sig=a%2Fb%3D"
            assertEquals(site, url, readerImageUrl(site, url)?.toExternalForm())
            assertNull(readerImageUrl(site, url.replace(domain, "$domain.example.org")))
            assertNull(readerImageUrl(site, url.replace(domain, "example@" + domain)))
            assertNull(readerImageUrl("Messenger", url))
        }
        assertNull(readerImageUrl("YouTube", "https://i.redd.it/post.jpg"))
        assertNull(readerImageUrl("Facebook", "https://evilfbcdn.net/post.jpg"))
        assertNull(readerImageUrl("Tumblr", "https://name.tumblr.com/post.jpg"))
    }

    @Test fun rejectCredentialsPortsMalformedAndNonCdnUrls() {
        val invalid = listOf(null, "", "https://i.redd.it/", "https://i.redd.it/abc#tracking",
            "https://i.redd.it/" + "a".repeat(8192), "https://i.redd.it:443/path",
            "https://user:pass@i.redd.it/image.png", "https://i.redd.it@localhost/file",
            "https://i.redd.it\\@example.org/file", "https://127.0.0.1/file", "https://[::1]/file",
            "http://i.redd.it/file", "data:image/png;base64,AA==", "file:///data/image",
            "//i.redd.it/image", "https://www.reddit.com/file", "https://any.i.redd.it/file")
        for (value in invalid) assertNull(value, readerImageUrl("Reddit", value))
    }

    @Test fun limitBytesEvenForChunkedResponses() {
        val bytes = ByteArray(32_777) { it.toByte() }
        assertArrayEquals(bytes, readerImageBytes(bytes.inputStream()))
        assertNull(readerImageBytes(ByteArray(4 * 1024 * 1024 + 1).inputStream()))
    }

    @Test fun boundDecodedSizeBeforeAllocatingPixels() {
        assertNull(readerImageSample(-1, 360))
        assertNull(readerImageSample(10, 0))
        assertNull(readerImageSample(1, Int.MAX_VALUE))
        assertNull(readerImageSample(9000, 9000))
        assertEquals(1, readerImageSample(640, 480))
        assertEquals(2, readerImageSample(1025, 800))
        assertEquals(4, readerImageSample(2048, 4096))
    }
}
