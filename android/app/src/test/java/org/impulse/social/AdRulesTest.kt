package org.impulse.social

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class AdRulesTest {
    @Test fun decisionsAreScopedBoundedAndRetryFailures() {
        val cache = RequestDecisions(2)
        var calls = 0
        fun resolve(page: String, type: String, result: Int) =
            cache.resolve(page, "https://cdn.example.org/asset", type) { calls++; result }
        assertEquals(1, resolve("reddit", "image", 1))
        assertEquals(1, resolve("reddit", "image", 0))
        assertEquals(1, calls)
        assertEquals(2, resolve("reddit", "script", 2))
        assertEquals(0, resolve("facebook", "image", 0))
        assertEquals(0, resolve("reddit", "image", 0))
        assertEquals(4, calls)
        assertTrue(runCatching { cache.resolve("reddit", "failed", "image") { error("timeout") } }.isFailure)
        assertEquals(1, cache.resolve("reddit", "failed", "image") { 1 })
        assertEquals(0, RequestDecisions().resolve("reddit", "failed", "image") { 0 })
    }

    @Test fun customPagesAlwaysStayOnThePrimaryOrigin() {
        for (site in sites) {
            val url = site.startUrl(0, "/my-page?sort=new")
            assertTrue(site.accepts(url))
            assertEquals("https://www.${site.name.lowercase()}.com/my-page?sort=new", url)
            for (bad in listOf("", "//example.org", "/\\example.org", "https://example.org", "/%ZZ")) {
                assertEquals(site.landing(1), site.startUrl(1, bad))
            }
        }
    }

    @Test fun profileNamesPreserveExistingStoresAndSeparateAccounts() {
        val stores = mutableSetOf<String>()
        for (site in sites) {
            assertEquals(site.name, site.profileName(1))
            for (number in 1..12) assertTrue(stores.add(site.profileName(number)))
        }
    }

    @Test fun destinationsMatchSiteOrderAndStayInScope() {
        assertEquals(listOf("Instagram", "YouTube", "Reddit", "Facebook", "Pinterest",
            "Threads", "TikTok", "Tumblr", "Messenger"), sites.map { it.name })
        assertEquals(28, sites.sumOf { it.destinations.size })
        for (site in sites) {
            assertEquals(site.landing(0), site.landing(-1))
            assertEquals(site.landing(0), site.landing(999))
            for ((index, url) in site.destinations.withIndex()) {
                assertEquals(url, site.landing(index))
                assertTrue(url, site.accepts(url))
                assertFalse(site.accepts(url.replace("https:", "http:")))
                assertFalse(site.accepts(url.replace("https://", "https://user@")))
                // These two services share sign-in and messaging redirects.
                val expected = if (site.name in setOf("Facebook", "Messenger")) {
                    setOf("Facebook", "Messenger")
                } else setOf(site.name)
                assertEquals(expected, sites.filter { it.accepts(url) }.map { it.name }.toSet())
            }
        }
        assertEquals("https://www.instagram.com/explore/search/", sites[0].landing(2))
        assertEquals("https://www.youtube.com/playlist?list=WL", sites[1].landing(1))
        assertEquals("https://chat.reddit.com/", sites[2].landing(2))
        assertEquals("https://www.facebook.com/groups/", sites[3].landing(3))
        assertFalse(sites[5].accepts("https://www.threads.com.example.org/"))
        assertFalse(sites[6].accepts("https://www.tiktok.com:8090/"))
    }
    @Test fun messengerAcceptsWebChatsAndRejectsExternalIntents() {
        val messenger = sites[8]
        assertEquals(listOf("https://www.facebook.com/messages/", "https://www.facebook.com/messages/requests/",
            "https://www.facebook.com/messages/archived/"), messenger.destinations)
        assertTrue(messenger.accepts("https://www.messenger.com/t/12345"))
        assertTrue(messenger.accepts("https://m.facebook.com/login/?next=%2Fmessages%2F"))
        for (url in listOf("intent://chat", "javascript:void(0)",
            "https://www.messenger.com.example.org/", "https://www.messenger.com@other.example/",
            "https://www.messenger.com:8080/")) {
            assertFalse(messenger.accepts(url))
        }
    }
    @Test fun homeOpensSiteRootAndMessengerUsesTheChatInbox() {
        for (site in sites.take(8)) {
            assertEquals("https://www.${site.name.lowercase()}.com/", site.startUrl(4, ""))
        }
        assertEquals(INBOX, sites[8].landing(4))
        assertEquals("https://www.reddit.com/r/Android/", sites[2].startUrl(4, "/r/Android/"))
    }

    @Test fun chatsStayInTheSelectedProfileAndUseDesktopWeb() {
        for (site in listOf(sites[3], sites[8])) {
            assertEquals(INBOX, site.chatUrl("https://m.facebook.com/messages"))
            assertEquals(INBOX + "t/42?ref=x", site.chatUrl("https://m.messenger.com/t/42?ref=x"))
            assertEquals(INBOX + "t/42", site.chatUrl("fb-messenger://thread/42"))
            assertEquals(INBOX, site.chatUrl("intent://inbox/#Intent;package=com.facebook.orca;end"))
            assertEquals(INBOX, site.chatUrl(INBOX))
            assertNull(site.chatUrl("https://www.facebook.com/login/?next=/messages/"))
            assertNull(site.chatUrl("https://www.messenger.com.example.org/t/42"))
            assertNull(site.chatUrl("intent://example.org/#Intent;package=com.other;end"))
        }
        assertNull(sites[1].chatUrl("fb-messenger://thread/42"))
        val desktop = desktopAgent("Mozilla/5.0 (Linux; Android 15; wv) Chrome/145.1 Mobile")
        assertTrue(desktop.contains("Chrome/145.1"))
        assertFalse(desktop.contains("Mobile"))
    }

    @Test fun youtubeAdPathsLeaveVideoAndPlayerDataAlone() {
        val rules = AdRules("")
        assertTrue(rules.blocks("m.youtube.com", "/pagead/interaction/"))
        assertTrue(rules.blocks("www.youtube.com", "/youtubei/v1/ad_break"))
        assertFalse(rules.blocks("www.youtube.com", "/youtubei/v1/player"))
        assertFalse(rules.blocks("r2.googlevideo.com", "/videoplayback"))
        assertFalse(rules.blocks("notyoutube.com", "/pagead/interaction/"))
    }
    @Test fun pauseDisablesScriptsNetworkRulesAndPlaybackGuard() {
        val custom = "||ads.example.org^"
        val paused = SessionFilters(true, true, true, custom)
        assertFalse(paused.enabled)
        assertFalse(paused.requireGesture)
        assertNull(paused.rules)
        val active = SessionFilters(false, true, true, custom)
        assertTrue(active.enabled)
        assertTrue(active.requireGesture)
        assertTrue(active.rules!!.blocks("ads.example.org"))
        val cosmeticOnly = SessionFilters(false, false, false, custom)
        assertTrue(cosmeticOnly.enabled)
        assertFalse(cosmeticOnly.requireGesture)
        assertNull(cosmeticOnly.rules)
    }

    @Test fun blocksHostAndDescendants() {
        val rules = AdRules(".sponsored\n ||ads.example.org^ \n||Example.NET^")
        assertTrue(rules.blocks("tracker.doubleclick.net"))
        assertTrue(rules.blocks("ads.example.org"))
        assertTrue(rules.blocks("cdn.ADS.EXAMPLE.ORG."))
        assertTrue(rules.blocks("example.net"))
        assertFalse(rules.blocks("example.org"))
        assertFalse(rules.blocks("notads.example.org"))
        assertFalse(rules.blocks("ads.example.org.evil"))
        assertFalse(rules.blocks(null))
    }
    @Test fun ignoresInvalidAndCosmeticRules() {
        val rules = AdRules("||com^\n||*.co.uk^\n||-ads.org^\n||bad..host^\n||foo.org/path^\n.video\nbar.org")
        for (host in listOf("news.com", "uk.co.uk", "-ads.org", "bad..host", "foo.org", "bar.org")) {
            assertFalse(host, rules.blocks(host))
        }
    }
}
