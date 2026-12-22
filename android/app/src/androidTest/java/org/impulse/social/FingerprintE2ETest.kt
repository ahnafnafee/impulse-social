package org.impulse.social

import android.app.Activity
import android.content.Intent
import android.os.SystemClock
import android.view.View
import android.webkit.ValueCallback
import android.webkit.WebView
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/** End-to-end fingerprint checks against a real System WebView. */
@RunWith(AndroidJUnit4::class)
class FingerprintE2ETest {

    private fun eval(web: WebView, js: String): String {
        val latch = CountDownLatch(1)
        var result = ""
        android.os.Handler(android.os.Looper.getMainLooper()).post {
            web.evaluateJavascript(js) { value: String? -> result = value.orEmpty(); latch.countDown() }
        }
        assertTrue("JS evaluation timed out", latch.await(15, TimeUnit.SECONDS))
        return result.trim('"')
    }

    private fun fingerprintWebView(desktop: Boolean): Pair<WebView, String> {
        var web: WebView? = null
        var userAgent = ""
        val scenario = androidx.test.core.app.ActivityScenario.launch<TestActivity>(
            Intent(InstrumentationRegistry.getInstrumentation().targetContext, TestActivity::class.java))
        scenario.onActivity { activity ->
            val view = WebView(activity)
            val profile = BrowserFingerprint.fromWebViewUserAgent(view.settings.userAgentString)
            BrowserFingerprint.applyTo(view, desktop)
            val script = BrowserFingerprint.documentStartScript(
                profile, desktop, activity.resources.displayMetrics.widthPixels,
                activity.resources.displayMetrics.heightPixels,
                BrowserRuntime.assets(activity.applicationContext).fingerprint)
            if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
                WebViewCompat.addDocumentStartJavaScript(view, script, setOf("https://www.youtube.com"))
                view.loadDataWithBaseURL("https://www.youtube.com/", "<html><body>fingerprint</body></html>", "text/html", "UTF-8", null)
            } else {
                view.loadDataWithBaseURL("https://www.youtube.com/", "<html><body>fingerprint</body></html>", "text/html", "UTF-8", null)
                eval(view, script)
            }
            activity.addContentView(view, android.view.ViewGroup.LayoutParams(-1, -1))
            web = view
            userAgent = view.settings.userAgentString
        }
        return web!! to userAgent
    }

    private fun report(web: WebView): String {
        return eval(web,
            "navigator.userAgent + '|' + navigator.platform + '|' + navigator.webdriver + '|' + " +
            "screen.width + 'x' + screen.height + '|' + (window.__impulseFingerprint === true) + '|' + " +
            "(navigator.userAgentData ? navigator.userAgentData.brands[0].brand + '/' + navigator.userAgentData.mobile + '/' + navigator.userAgentData.platform : 'none') + '|' + " +
            "('chrome' in window)")
    }

    @Test fun mobileFingerprintIsCoherentInRealWebView() {
        val (web, userAgent) = fingerprintWebView(desktop = false)
        val parts = report(web).split("|")
        assertEquals(7, parts.size)
        assertTrue(parts[0].contains("Android") && parts[0].contains("Mobile"))
        assertTrue(parts[0].contains("Chrome/"))
        assertTrue(parts[1].startsWith("Linux ") && parts[1].endsWith("64"))
        assertEquals("false", parts[2])
        assertEquals("true", parts[4])
        assertEquals("Google Chrome/true/Android", parts[5])
        assertEquals("true", parts[6])
        // Screen reports the physical display, not a desktop size.
        val dims = parts[3].split("x").map { it.toInt() }
        assertEquals(web.resources.displayMetrics.widthPixels, dims[0])
        assertEquals(web.resources.displayMetrics.heightPixels, dims[1])
        // The native UA and the JS fingerprint agree on the form factor.
        assertTrue(userAgent.contains("Mobile"))
    }

    @Test fun desktopFingerprintIsCoherentInRealWebView() {
        val (web, _) = fingerprintWebView(desktop = true)
        val parts = report(web).split("|")
        assertTrue(parts[0].contains("Windows NT 10.0"))
        assertTrue(parts[0].contains("Chrome/"))
        assertEquals("Win32", parts[1])
        assertEquals("false", parts[2])
        assertEquals("1920x1080", parts[3])
        assertEquals("true", parts[4])
        assertEquals("Google Chrome/false/Windows", parts[5])
        assertEquals("true", parts[6])
    }

    private fun findWebView(root: View): WebView? {
        if (root is WebView) return root
        if (root is android.view.ViewGroup) for (i in 0 until root.childCount) {
            findWebView(root.getChildAt(i))?.let { return it }
        }
        return null
    }

    @Test fun browserActivityInstallsFingerprintBeforeSiteScript() {
        // A local fixture keeps the test offline: shouldInterceptRequest
        // serves it for the landing URL, exactly like a real navigation.
        val fixture = File(InstrumentationRegistry.getInstrumentation().targetContext.filesDir, "fixture.html")
        fixture.writeText("<html><body>fixture</body></html>")
        val session = """{"site":1,"minutes":0,"options":{}}"""
        val intent = Intent(InstrumentationRegistry.getInstrumentation().targetContext,
            BrowserActivity::class.java).putExtra("session", session)
        val scenario = androidx.test.core.app.ActivityScenario.launch<BrowserActivity>(intent)
        var web: WebView? = null
        var userAgent = ""
        val deadline = SystemClock.elapsedRealtime() + 60_000
        while (SystemClock.elapsedRealtime() < deadline) {
            scenario.onActivity {
                web = findWebView(it.window.decorView)
                if (web != null) userAgent = web!!.settings.userAgentString
            }
            if (web != null) break
            Thread.sleep(1000)
        }
        assertNotNull("WebView never appeared", web)
        // Evaluate from the test thread; eval posts to the main looper itself.
        assertTrue(userAgent.contains("Mobile"))
        assertEquals("true", eval(web!!, "window.__impulseFingerprint === true ? 'true' : 'false'"))
        scenario.close()
    }
}
