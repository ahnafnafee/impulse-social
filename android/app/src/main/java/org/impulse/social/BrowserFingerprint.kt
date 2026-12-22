package org.impulse.social

import android.os.Build
import android.webkit.CookieManager
import android.webkit.WebSettings
import android.webkit.WebView
import javax.net.ssl.HttpsURLConnection

/**
 * One Chromium build, one device form factor. The native UA, the Client
 * Hints, the JS navigator/screen reports, the viewport and the native API
 * headers all derive from the same [Profile], so a site sees one coherent
 * browser: a mobile UA with a mobile viewport, touch and physical screen,
 * or a desktop UA with a desktop viewport, mouse and 1920x1080 screen.
 *
 * The profile is read from the System WebView's own reported UA once,
 * before we override it, so an upstream WebView update refreshes the
 * fingerprint on the next launch instead of leaving a stale one behind.
 *
 * Apply [applyTo] before the first [WebView.loadUrl] and register
 * [documentStartScript] before any site script; both must agree with the UA.
 */
internal object BrowserFingerprint {
    const val ACCEPT_LANGUAGE = "en-US,en;q=0.9"

    data class Profile(
        val chromeMajor: Int,
        val chromeFull: String,
        val androidRelease: String = Build.VERSION.RELEASE ?: "14",
        val androidModel: String = Build.MODEL ?: "Pixel 8",
        val manufacturer: String = Build.MANUFACTURER ?: "Google",
        val buildId: String = Build.ID ?: "UP1A.231005.007",
    )

    private val chromeRegex = Regex("Chrome/(\\d+)(?:\\.(\\d+))?(?:\\.(\\d+))?(?:\\.(\\d+))?")

    /** Read the engine's own UA once, before we override it. */
    fun fromWebViewUserAgent(raw: String): Profile {
        val match = chromeRegex.find(raw) ?: return Profile(131, "131.0.6774.70")
        val parts = match.groupValues.drop(1).filter { it.isNotEmpty() }.toMutableList()
        while (parts.size < 4) parts.add("0")
        return Profile(parts[0].toInt(), parts.joinToString("."))
    }

    /** Mobile form factor: Android device, touch, physical screen, narrow viewport. */
    fun mobileUserAgent(profile: Profile): String =
        "Mozilla/5.0 (Linux; Android ${profile.androidRelease}; ${profile.manufacturer} ${profile.androidModel} Build/${profile.buildId}) " +
            "AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/${profile.chromeFull} Mobile Safari/537.36"

    /** Desktop form factor: Windows workstation, mouse, wide viewport. */
    fun desktopUserAgent(profile: Profile): String =
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${profile.chromeFull} Safari/537.36"

    fun userAgent(desktop: Boolean, profile: Profile): String =
        if (desktop) desktopUserAgent(profile) else mobileUserAgent(profile)

    /** Last profile captured from a real WebView; native API requests reuse it. */
    @Volatile var currentProfile: Profile = Profile(131, "131.0.6774.70")
        private set

    /** Base settings for one form factor; callers may still toggle autoplay/mixed-content. */
    fun applyTo(web: WebView, desktop: Boolean) {
        val profile = fromWebViewUserAgent(web.settings.userAgentString)
        currentProfile = profile
        web.settings.apply {
            userAgentString = userAgent(desktop, profile)
            javaScriptEnabled = true
            domStorageEnabled = true
            setGeolocationEnabled(true)
            javaScriptCanOpenWindowsAutomatically = true
            loadsImagesAutomatically = true
            cacheMode = WebSettings.LOAD_DEFAULT
            useWideViewPort = desktop
            loadWithOverviewMode = desktop
            setSupportZoom(true)
            builtInZoomControls = desktop
            displayZoomControls = false
            mediaPlaybackRequiresUserGesture = false
        }
    }

    fun acceptCookies(cookies: CookieManager, web: WebView) {
        cookies.setAcceptCookie(true)
        cookies.setAcceptThirdPartyCookies(web, true)
    }

    /**
     * Document-start JS making navigator/screen report the same form factor
     * as the UA: desktop gets Win32, a mouse and a 1920x1080 screen; mobile
     * gets Linux arm64, touch and the physical display size.
     */
    fun documentStartScript(profile: Profile, desktop: Boolean, screenWidth: Int, screenHeight: Int, fingerprintJs: String): String =
        "($fingerprintJs)({\"chromeMajor\":${profile.chromeMajor},\"desktop\":$desktop,\"brand\":\"Google Chrome\"," +
            "\"arch\":\"${if ((Build.SUPPORTED_ABIS?.firstOrNull() ?: "").startsWith("x86")) "Linux x86_64" else "Linux arm64"}\"," +
            "\"screenWidth\":${if (desktop) 1920 else screenWidth},\"screenHeight\":${if (desktop) 1080 else screenHeight}})"

    /** Browser-like headers for native (non-WebView) API requests. */
    fun applyTo(connection: HttpsURLConnection, profile: Profile, accept: String, referer: String?) {
        connection.setRequestProperty("User-Agent", mobileUserAgent(profile))
        connection.setRequestProperty("Accept", accept)
        connection.setRequestProperty("Accept-Language", ACCEPT_LANGUAGE)
        if (referer != null) connection.setRequestProperty("Referer", referer)
    }

    fun apiUserAgent(): String = "ImpulseSocial/${BuildConfig.VERSION_NAME}"
}
