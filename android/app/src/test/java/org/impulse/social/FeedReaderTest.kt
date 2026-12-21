package org.impulse.social

import org.junit.Assert.*
import org.junit.Test

class FeedReaderTest {
    @Test fun keepOnlyTheSameYouTubeWatchPlayerAcrossHistoryUpdates() {
        val youtube = sites.single { it.name == "YouTube" }
        val watch = "https://m.youtube.com/watch?v=a-1"
        assertTrue(youtube.sameReaderWatch(watch, watch))
        assertTrue(youtube.sameReaderWatch(watch, "https://m.youtube.com/watch?list=x&v=a-1&t=85#comments"))
        for (next in listOf("watch?v=b", "watch?v=a-1&v=b", "watch?t=85", "shorts/a-1", "results?v=a-1")) {
            assertFalse(youtube.sameReaderWatch(watch, "https://m.youtube.com/$next"))
        }
        assertFalse(youtube.sameReaderWatch(watch, "https://www.youtube.com/watch?v=a-1"))
        assertFalse(youtube.sameReaderWatch(watch, "https://m.youtube.com.evil.example/watch?v=a-1"))
        assertFalse(sites.single { it.name == "Reddit" }.sameReaderWatch(watch, watch))
    }

    @Test fun keepAnApprovedVideoInReaderWhenThereIsNoPagePlayer() {
        assertEquals(ReaderPlayback.MEDIA, readerPlayback(true, true, false, false, false, 0, direct = true))
        assertEquals(ReaderPlayback.MEDIA, readerPlayback(false, true, true, false, false, 3, direct = true))
        assertEquals(ReaderPlayback.TEXT, readerPlayback(false, true, true, false, true, 0, direct = true))
        assertEquals(ReaderPlayback.MEDIA, readerPlayback(true, true, false, true, false, 0, direct = true))
    }

    @Test fun galleriesKeepTrustedSlidesInOrderWithinTheLimit() {
        val pictures = (1..25).map { "https://i.redd.it/$it.jpg" }
        assertEquals(pictures.take(20), readerSlides("Reddit", pictures, false))
        assertEquals(pictures.take(2), readerSlides("Reddit", listOf(
            pictures[0], "https://i.redd.it.evil.example/1.jpg", pictures[1], pictures[0]
        ), false))
        assertTrue(readerSlides("Reddit", pictures, true).isEmpty())
        assertTrue(readerSlides("YouTube", pictures, false).isEmpty())
    }

    @Test fun encodeSearchTextAsOneQueryOnTheCurrentSite() {
        val reddit = sites.single { it.name == "Reddit" }
        val youtube = sites.single { it.name == "YouTube" }
        assertEquals("https://old.reddit.com/search/?q=C%2B%2B+%26+Kotlin",
            reddit.readerSearchUrl("https://old.reddit.com/r/books/comments/abc/title/", " C++ & Kotlin "))
        assertEquals("https://m.youtube.com/results?search_query=tea%2Fcoffee%3F%23",
            youtube.readerSearchUrl("https://m.youtube.com/watch?v=123", "tea/coffee?#"))
        for ((site, page) in listOf(reddit to "https://www.reddit.com/", youtube to "https://www.youtube.com/")) {
            for (query in listOf("日本語", "A + B", "b&sort=best", "https://other.example?q=123", "100%")) {
                val url = site.readerSearchUrl(page, query)!!
                assertTrue(url.startsWith(page))
                assertEquals(query, site.readerSearchQuery(url))
                assertFalse(site.readerLink(page, url))
            }
            assertNull(site.readerSearchUrl(page, "    "))
            assertNull(site.readerSearchUrl(page, "a".repeat(251)))
            assertNull(site.readerSearchUrl(page, "a\nb"))
        }
        assertEquals("bread baking", reddit.readerSearchQuery("https://www.reddit.com/r/food/search?sort=top&q=bread%20baking"))
        assertNull(reddit.readerSearchQuery("https://www.reddit.com/r/food/comments/abc/search/?q=test"))
        assertNull(youtube.readerSearchQuery("https://www.youtube.com/results?search_query=%00"))
    }

    @Test fun rejectPrivateAndUnsupportedSearchOrigins() {
        val reddit = sites.single { it.name == "Reddit" }
        val youtube = sites.single { it.name == "YouTube" }
        for (source in listOf("https://chat.reddit.com/", "https://accounts.reddit.com/",
            "https://www.reddit.com/message/inbox/", "https://www.reddit.com/login/",
            "https://www.reddit.com.evil.example/", "https://other@www.reddit.com/",
            "https://www.reddit.com/u/name/../search", "http://www.reddit.com/")) {
            assertNull(source, reddit.readerSearchUrl(source, "books"))
        }
        assertNull(youtube.readerSearchUrl("https://accounts.google.com/", "music"))
        assertNull(youtube.readerSearchUrl("https://consent.youtube.com/", "music"))
        assertNull(sites.first { it.name == "Facebook" }.readerSearchUrl("https://www.facebook.com/", "news"))
    }

    @Test fun recognizeGroupPostRedirectsWithoutAdmittingQueriesAsCardLinks() {
        val facebook = sites.single { it.name == "Facebook" }
        val page = "https://m.facebook.com/"
        val groupUrl = page + "groups/books/?ref=feed&multi_permalinks=123"
        assertTrue(facebook.readerDetailPage(groupUrl))
        assertFalse(facebook.readerLink(page, groupUrl))
        assertFalse(facebook.readerDetailPage(page + "groups/books/?ref=feed"))
        assertTrue(facebook.readerLink(page, page + "posts/123"))
    }

    @Test fun recognizeDirectRedditPermalinksWithoutAFeedOrSavedCard() {
        val reddit = sites.single { it.name == "Reddit" }
        for (url in listOf(
            "https://www.reddit.com/comments/123/?sort=top",
            "https://old.reddit.com/r/books/comments/abc/title/def/",
            "https://www.reddit.com/user/first-last/comments/abc/title/",
            "https://reddit.com/u/first-last/comments/abc/title/#comment"
        )) assertTrue(url, reddit.readerDetailPage(url))
        for (url in listOf(
            "https://accounts.reddit.com/comments/abc/",
            "https://chat.reddit.com/comments/abc/",
            "https://www.reddit.com/user/test/comments/",
            "https://www.reddit.com/comments/abc/../login",
            "https://www.reddit.com.evil.example/comments/abc/"
        )) assertFalse(url, reddit.readerDetailPage(url))
    }

    @Test fun waitForThePlayerBeforeCoveringAnOpenedVideo() {
        for (attempt in 0..2) {
            // Either the original card or a later detail scan can identify the video.
            assertEquals(ReaderPlayback.WAIT, readerPlayback(true, false, false, false, false, attempt))
            assertEquals(ReaderPlayback.WAIT, readerPlayback(false, true, false, false, false, attempt))
        }
        assertEquals(ReaderPlayback.WEBSITE, readerPlayback(true, false, false, false, false, 3))
        assertEquals(ReaderPlayback.PLAYER, readerPlayback(true, true, false, true, false, 3))
        assertEquals(ReaderPlayback.TEXT, readerPlayback(true, true, false, true, true, 0))
        assertEquals(ReaderPlayback.TEXT, readerPlayback(false, false, false, false, false, 0))
    }

    @Test fun treatGifImagesSeparatelyFromVideoBackedAnimations() {
        assertEquals(ReaderPlayback.TEXT, readerPlayback(true, false, true, false, false, 0))
        assertEquals(ReaderPlayback.WAIT, readerPlayback(false, true, true, false, false, 0))
        assertEquals(ReaderPlayback.PLAYER, readerPlayback(false, true, true, true, false, 1))
    }

    @Test fun applyVideoPostFiltersOnlyToTheIntendedRoutes() {
        val reddit = sites.single { it.name == "Reddit" }
        assertFalse(reddit.readerShortRoute("/r/video/comments/123/shorts/"))
        assertEquals("Video posts hidden", reddit.readerVideoNotice(true, false))
        assertEquals("", reddit.readerVideoNotice(false, false))
        val youtube = sites.single { it.name == "YouTube" }
        assertTrue(youtube.readerShortRoute("/shorts/abc"))
        assertFalse(youtube.readerShortRoute("/watch"))
        assertEquals("", youtube.readerVideoNotice(true, false))
        assertEquals("Videos hidden", youtube.readerVideoNotice(false, true))
        assertTrue(sites.single { it.name == "Instagram" }.readerShortRoute("/creator/reel/abc"))
        assertTrue(sites.single { it.name == "Facebook" }.readerShortRoute("/reels/123"))
        val tiktok = sites.single { it.name == "TikTok" }
        assertFalse(tiktok.readerShortRoute("/@creator/photo/123"))
        assertTrue(tiktok.readerShortRoute("/@creator/video/123"))
    }

    @Test fun acceptMobileAndDesktopFacebookPermalinksWithoutTrackingParameters() {
        val site = sites.single { it.name == "Facebook" }
        for (origin in listOf("https://m.facebook.com", "https://www.facebook.com")) {
            for (route in listOf(
                "/story.php?story_fbid=pfbid123&id=456", "/permalink.php?story_fbid=123",
                "/photo.php?fbid=123", "/photo/?fbid=123", "/watch/?v=123", "/video.php?v=123",
                "/reel/123/", "/reels/123", "/page.name/videos/123", "/videos/123/",
                "/groups/gardening/posts/abc/", "/groups/123/permalink/456",
                "/page-name/posts/abc", "/page/photos/a.123/456/"
            )) {
                assertTrue(route, site.readerLink("$origin/home.php", origin + route))
                assertTrue(route, site.readerDetailPage(origin + route))
                assertFalse(route, site.readerLink("$origin/", origin + route + "&next=logout"))
            }
            for (route in listOf("/story.php?id=123", "/story.php?story_fbid=&id=123", "/watch/?v=x",
                "/photo.php?fbid=123#info", "/messages/t/123", "/reels/", "/groups/post/../settings")) {
                assertFalse(route, site.readerLink("$origin/", origin + route))
            }
        }
        for (host in listOf("messenger.com", "accountscenter.facebook.com")) {
            assertFalse(site.readerLink("https://$host/", "https://$host/reel/123"))
        }
    }

    @Test fun leaveDetailWhenNavigationReturnsToAnotherFeed() {
        val reddit = sites.single { it.name == "Reddit" }
        assertTrue(reddit.readerDetailPage("https://www.reddit.com/r/books/comments/abc/slug/?sort=new"))
        assertFalse(reddit.readerDetailPage("https://www.reddit.com/r/books/"))
        assertFalse(reddit.readerDetailPage("https://www.reddit.com/login/"))
        val youtube = sites.single { it.name == "YouTube" }
        assertTrue(youtube.readerDetailPage("https://m.youtube.com/watch?v=123&list=456"))
        assertFalse(youtube.readerDetailPage("https://m.youtube.com/feed/subscriptions"))
    }

    @Test fun includeShortFormAndPhotoRoutesWithoutAcceptingOtherOrigins() {
        for ((name, route) in mapOf(
            "YouTube" to "/shorts/-Abc_123", "Instagram" to "/reels/abc123/",
            "TikTok" to "/@author/photo/234"
        )) {
            val site = sites.single { it.name == name }
            val page = site.landing(4)
            val url = page.removeSuffix("/") + route
            assertTrue(url, site.readerLink(page, url))
            assertFalse(site.readerLink(page, url + "?redirect=home"))
            assertFalse(site.readerLink(page, url.replace("www.", "")))
        }
        val threads = sites.single { it.name == "Threads" }
        assertTrue(threads.readerLink("https://threads.net/", "https://threads.net/@user/post/abc"))
    }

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
