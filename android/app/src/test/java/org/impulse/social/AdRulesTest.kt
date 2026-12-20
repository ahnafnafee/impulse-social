package org.impulse.social

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class AdRulesTest {
    @Test fun destinationsMatchSiteOrderAndStayInScope() {
        assertEquals(listOf("Instagram", "YouTube", "Reddit", "Facebook", "Pinterest",
            "Threads", "TikTok", "Tumblr", "Messenger", "Telegram"), sites.map { it.name })
        assertEquals(30, sites.sumOf { it.destinations.size })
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
    @Test fun messagingSitesAcceptWebChatsAndRejectExternalIntents() {
        val messenger = sites[8]
        val telegram = sites[9]
        assertEquals(listOf("https://www.messenger.com/", "https://www.messenger.com/requests/",
            "https://www.messenger.com/archived/"), messenger.destinations)
        assertEquals(listOf("https://web.telegram.org/a/", "https://web.telegram.org/k/"),
            telegram.destinations)
        assertTrue(messenger.accepts("https://www.messenger.com/t/12345"))
        assertTrue(messenger.accepts("https://m.facebook.com/login/?next=%2Fmessages%2F"))
        assertTrue(telegram.accepts("https://web.telegram.org/a/#-10012345"))
        assertTrue(telegram.accepts("https://web.telegram.org/k/#@example"))
        for (url in listOf("tg://resolve?domain=example", "intent://chat", "javascript:void(0)",
            "https://www.messenger.com.example.org/", "https://web.telegram.org@other.example/",
            "https://web.telegram.org:8080/a/", "https://t.me/example")) {
            assertFalse(messenger.accepts(url))
            assertFalse(telegram.accepts(url))
        }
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
