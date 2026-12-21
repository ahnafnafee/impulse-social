package org.impulse.social

import org.junit.Assert.*
import org.junit.Test

class FeedReaderTest {
    @Test fun openOnlyPostRoutesOnTheCurrentSite() {
        val cases = mapOf(
            "Instagram" to "/p/Abc123/",
            "YouTube" to "/watch?v=Ab_c-123",
            "Reddit" to "/r/Android/comments/xyz/title/",
            "Facebook" to "/somepage/posts/123",
            "Pinterest" to "/pin/123/",
            "Threads" to "/@name/post/Code",
            "TikTok" to "/@name/video/123",
            "Tumblr" to "/author/123456/title"
        )
        for (site in sites) {
            val page = site.landing(4)
            val url = page.removeSuffix("/") + (cases[site.name] ?: "/messages")
            assertEquals(site.name, site.name in cases, site.readerLink(page, url))
            for (bad in listOf(url.replace("https:", "http:"), url.replace("://", "://name@"),
                url.replace(".com/", ".com.example.com/"), "javascript:alert(1)", page + "logout",
                page + "login", url + "#fragment", page + "a/../" + url.substringAfter(".com/"))) {
                assertFalse(bad, site.readerLink(page, bad))
            }
        }
        val yt = sites[1]
        assertFalse(yt.readerLink("https://m.youtube.com/", "https://accounts.google.com/watch?v=id"))
        assertFalse(yt.readerLink("https://m.youtube.com/", "https://m.youtube.com/watch?v=id&extra=1"))
    }
}
