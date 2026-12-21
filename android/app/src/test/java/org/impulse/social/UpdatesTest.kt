package org.impulse.social

import org.junit.Assert.*
import org.junit.Test

class UpdatesTest {
    @Test fun releaseMustMatchAppVersionDigestAndSigningKey() {
        val hash = "b".repeat(64)
        val signer = "bf190023294031f406fc824582ae532e58e1019d81bc226a1010a1f13da7390e"
        val app = "org.impulse.social"
        val release = Release("0.3.0", 15, hash)
        assertTrue(release.accepts(app, "0.3.0", 15, hash, signer))
        assertFalse(release.accepts(app, "0.3.0", 15, hash, null))
        assertFalse(release.accepts(app, "0.3.0", 15, hash, hash))
        assertFalse(release.accepts(app, "0.3.0", 15, signer, signer))
        assertFalse(release.accepts(app, "0.2.1", 15, hash, signer))
        assertFalse(release.accepts("org.other", "0.3.0", 15, hash, signer))
        assertFalse(release.accepts(app, "0.3.0", 14, hash, signer))
        assertTrue(runCatching { Release("2.0.1/redirect", 1, hash) }.isFailure)
        assertTrue(runCatching { Release("2.0.1", 1, "invalid") }.isFailure)
    }

    @Test fun resourceTypesAndRuleSyntaxStayDistinct() {
        assertEquals("script", resourceType(mapOf("Sec-Fetch-Dest" to "script"), "/worker"))
        assertEquals("xmlhttprequest", resourceType(mapOf("sec-fetch-dest" to "empty"), "/x.mp4"))
        assertEquals("image", resourceType(mapOf("accept" to "image/avif"), "/icon"))
        assertEquals("stylesheet", resourceType(emptyMap(), "/site.css"))
        assertEquals("media", resourceType(emptyMap(), "/clip.mp4"))
        for (filter in listOf("||example.com^", "@@||example.com^", "example.com##aside", "##.ad", "#@#.ad")) {
            assertTrue(isUboRule(filter))
        }
        for (css in listOf("#ad", ".post", "aside:has(.banner)", "[data-ad]")) assertFalse(isUboRule(css))
    }
}
