package org.impulse.social

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AdRulesTest {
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
