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

    @Test fun redditGifPreviewsAndExternalPostersAreRestrictedToKnownHosts() {
        for (host in listOf("media.giphy.com", "media0.giphy.com", "media4.giphy.com", "media.tenor.com")) {
            val base = "https://$host/media/example/"
            assertNotNull(readerImageUrl("Reddit", base + "reaction.gif?size=small"))
            assertNotNull(readerImageUrl("Reddit", base + "reaction.webp"))
            assertNull(readerImageUrl("Reddit", base + "reaction.mp4?filename=sample.gif"))
            assertNull(readerImageUrl("Facebook", base + "reaction.gif"))
        }
        assertNotNull(readerImageUrl("Reddit", "https://preview.redd.it/a.gif?format=pjpg"))
        assertNull(readerImageUrl("Reddit", "https://other.giphy.com/media/a.gif"))
        assertNull(readerImageUrl("Reddit", "https://media.tenor.com.example.org/media/a.gif"))
    }

    @Test fun acceptOnlyDirectImagePostersOnRedditThumbnailHosts() {
        for (host in listOf("thumbs.redgifs.com", "thumbs2.redgifs.com", "thumbs44.redgifs.com")) {
            val url = "https://$host/Preview-mobile.webp?size=640"
            assertNotNull(readerImageUrl("Reddit", url))
            assertNull(readerImageUrl("Threads", url))
            assertNull(readerImageUrl("Reddit", url.replace(".webp", ".mp4")))
            assertNull(readerImageUrl("Reddit", url.replace(host, "$host.example.org")))
        }
        assertNull(readerImageUrl("Reddit", "https://thumbs2.redgifs.com/api?file=post.jpg"))
        assertNull(readerImageUrl("Reddit", "https://www.redgifs.com/watch/image.gif"))
        assertNull(readerImageUrl("Reddit", "https://thumbs-malicious.redgifs.com/post.png"))
    }

    @Test fun limitBytesEvenForChunkedResponses() {
        val bytes = ByteArray(32_777) { it.toByte() }
        assertArrayEquals(bytes, readerImageBytes(bytes.inputStream()))
        assertNull(readerImageBytes(ByteArray(4 * 1024 * 1024 + 1).inputStream()))
    }

    @Test fun allowLargerAnimationsWithinDeclaredAndStreamedLimits() {
        val bytes = ByteArray(4 * 1024 * 1024 + 1) { it.toByte() }
        val length = bytes.size.toLong()
        assertNull(readerImageBytes(bytes.inputStream(), length))
        assertArrayEquals(bytes, readerImageBytes(bytes.inputStream(), length, animated = true))
        assertArrayEquals(bytes, readerImageBytes(bytes.inputStream(), animated = true))
        assertNull(readerImageBytes(bytes.inputStream(), 12L * 1024 * 1024 + 1, animated = true))
        assertNull(readerImageBytes(bytes.inputStream(), Long.MAX_VALUE, animated = true))
        assertNull(readerImageBytes(bytes.inputStream(), 2, animated = true))
        assertNull(readerImageBytes(byteArrayOf(0).inputStream(), 2, animated = true))
    }

    @Test fun boundDecodedSizeBeforeAllocatingPixels() {
        assertNull(readerImageSample(-1, 360))
        assertNull(readerImageSample(10, 0))
        assertNull(readerImageSample(1, Int.MAX_VALUE))
        assertNull(readerImageSample(9000, 9000))
        assertEquals(1, readerImageSample(640, 480))
        assertEquals(2, readerImageSample(1025, 800))
        assertEquals(4, readerImageSample(2048, 4096))
        assertEquals(1, readerImageSample(768, 480, animated = true))
        assertEquals(2, readerImageSample(900, 600, animated = true))
        assertEquals(4, readerImageSample(1920, 1080, animated = true))
        assertNull(readerImageSample(4096, 2160, animated = true))
    }
}
