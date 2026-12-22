package org.impulse.social

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class BrowserFingerprintTest {
    @Test fun profileFollowsTheInstalledWebViewVersion() {
        val profile = BrowserFingerprint.fromWebViewUserAgent(
            "Mozilla/5.0 (Linux; Android 14; Pixel 8 Pro Build/UP1A.231005.007) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/142.0.7441.99 Mobile Safari/537.36")
        assertEquals(142, profile.chromeMajor)
        assertEquals("142.0.7441.99", profile.chromeFull)
        // A short Chrome/NNN.N token still parses instead of falling back.
        assertEquals(145, BrowserFingerprint.fromWebViewUserAgent("Chrome/145.1 Mobile").chromeMajor)
        assertEquals(131, BrowserFingerprint.fromWebViewUserAgent("no version").chromeMajor)
    }

    @Test fun mobileAndDesktopFormFactorsAreCoherent() {
        val profile = BrowserFingerprint.Profile(131, "131.0.6774.70", "14", "Pixel 8", "Google", "UP1A.231005.007")
        val mobile = BrowserFingerprint.mobileUserAgent(profile)
        assertTrue(mobile.contains("Android 14"))
        assertTrue(mobile.contains("Mobile"))
        assertFalse(mobile.contains("Windows"))
        assertTrue(mobile.contains("Chrome/131.0.6774.70"))
        val desktop = BrowserFingerprint.desktopUserAgent(profile)
        assertTrue(desktop.contains("Windows NT 10.0"))
        assertTrue(desktop.contains("Chrome/131.0.6774.70"))
        assertFalse(desktop.contains("Mobile"))
        assertFalse(desktop.contains("Android"))
    }

    @Test fun desktopAgentPreservesTheChromeVersionFromTheNativeUa() {
        val desktop = desktopAgent("Mozilla/5.0 (Linux; Android 15; wv) Chrome/145.1 Mobile")
        assertTrue(desktop.contains("Chrome/145.1"))
        assertFalse(desktop.contains("Mobile"))
        assertTrue(desktop.contains("Windows NT 10.0"))
    }

    @Test fun documentStartScriptMatchesTheProfileAndFormFactor() {
        val profile = BrowserFingerprint.Profile(142, "142.0.7441.99")
        val mobile = BrowserFingerprint.documentStartScript(profile, desktop = false, 1080, 2400, "function installFingerprint(p){}")
        assertTrue(mobile.contains("\"chromeMajor\":142"))
        assertTrue(mobile.contains("\"desktop\":false"))
        assertTrue(mobile.contains("\"screenWidth\":1080"))
        assertTrue(mobile.contains("\"screenHeight\":2400"))
        val desktop = BrowserFingerprint.documentStartScript(profile, desktop = true, 1080, 2400, "function installFingerprint(p){}")
        // Desktop form factor always reports a desktop screen, whatever the phone's.
        assertTrue(desktop.contains("\"screenWidth\":1920"))
        assertTrue(desktop.contains("\"screenHeight\":1080"))
        assertEquals("en-US,en;q=0.9", BrowserFingerprint.ACCEPT_LANGUAGE)
    }
}
