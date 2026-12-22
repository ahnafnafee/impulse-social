package org.impulse.social

import android.app.Activity
import android.app.Dialog
import android.graphics.drawable.ColorDrawable
import android.content.Intent
import android.graphics.*
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.InsetDrawable
import android.graphics.drawable.RippleDrawable
import android.net.Uri
import android.os.*
import android.text.TextUtils
import android.view.*
import android.webkit.*
import android.widget.*
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.net.URI
import java.util.Locale

/** Domain-only rules for subresources. Never use substring matching against a full URL. */
internal class AdRules(custom: String) {
    private val domains = mutableSetOf(
        "doubleclick.net", "googlesyndication.com", "googleadservices.com",
        "adservice.google.com", "googletagservices.com", "google-analytics.com",
        "adnxs.com", "adsrvr.org", "amazon-adsystem.com", "rubiconproject.com",
        "openx.net", "pubmatic.com", "criteo.com", "criteo.net", "outbrain.com",
        "taboola.com", "scorecardresearch.com", "quantserve.com", "adsafeprotected.com",
        "moatads.com", "rlcdn.com", "bidswitch.net", "casalemedia.com", "smartadserver.com",
        "ads.reddit.com", "alb.reddit.com", "pagead2.google.com", "ad.doubleclick.net"
    )
    init {
        val label = Regex("[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?")
        for (line in custom.lineSequence()) {
            val rule = line.trim().lowercase(Locale.ROOT)
            if (!rule.startsWith("||") || !rule.endsWith('^')) continue
            val host = rule.substring(2, rule.length - 1)
            if (host.length <= 253 && '.' in host && host.split('.').all(label::matches)) {
                domains.add(host)
            }
        }
    }
    fun blocks(host: String?, path: String? = null): Boolean {
        var domain = host?.lowercase(Locale.ROOT)?.trimEnd('.') ?: return false
        if ((domain == "youtube.com" || domain.endsWith(".youtube.com")) && path != null &&
            (path.startsWith("/pagead/") || path.startsWith("/api/stats/ads") ||
             path.startsWith("/get_midroll_info") || path == "/youtubei/v1/ad_break")) return true
        while (domain.isNotEmpty()) {
            if (domain in domains) return true
            domain = domain.substringAfter('.', "")
        }
        return false
    }
}

internal class Site(val name: String, paths: List<String>, vararg allowed: String) {
    val hosts = allowed.toSet()
    val supportsReader = name != "Messenger"
    // A custom path can never supply the origin.
    val destinations = paths.map { if (it.startsWith('/')) "https://${allowed.first()}$it" else it }
    fun landing(index: Int) = if (index == 4 && name != "Messenger") "https://$allowedHost/"
        else destinations.getOrElse(index) { destinations.first() }
    fun startUrl(index: Int, path: String): String {
        if (!path.startsWith("/") || path.startsWith("//") || '\\' in path) return landing(index)
        val url = "https://${allowedHost}$path"
        return if (accepts(url)) url else landing(index)
    }
    fun accepts(raw: String): Boolean = runCatching {
        val uri = URI(raw)
        uri.scheme == "https" && uri.host in hosts && uri.rawUserInfo == null &&
            (uri.port == -1 || uri.port == 443)
    }.getOrDefault(false)

    private val allowedHost = allowed.first()
    val origins = hosts.map { "https://$it" }.toSet()

    // Profile 1 must keep the exact store name used before account switching.
    fun profileName(number: Int): String {
        require(number > 0)
        return if (number == 1) name else "${name}_$number"
    }
}

internal val sites = listOf(
    Site("Instagram", listOf("/direct/inbox/", "/accounts/activity/", "/explore/search/"),
        "www.instagram.com", "instagram.com", "accountscenter.instagram.com"),
    Site("YouTube", listOf("/feed/subscriptions", "/playlist?list=WL", "/feed/history"),
        "www.youtube.com", "youtube.com", "m.youtube.com", "accounts.google.com",
        "consent.youtube.com", "accounts.youtube.com", "consent.google.com"),
    Site("Reddit", listOf("/message/inbox/", "/user/me/saved/", "https://chat.reddit.com/"),
        "www.reddit.com", "reddit.com", "old.reddit.com", "accounts.reddit.com", "chat.reddit.com"),
    Site("Facebook", listOf("/messages/", "/marketplace/", "/events/", "/groups/"),
        "www.facebook.com", "facebook.com", "m.facebook.com", "accountscenter.facebook.com",
        "www.messenger.com", "messenger.com", "m.messenger.com"),
    Site("Pinterest", listOf("/search/pins/", "/news/", "/messages/"),
        "www.pinterest.com", "pinterest.com", "m.pinterest.com"),
    Site("Threads", listOf("/search", "/activity", "/saved"),
        "www.threads.com", "threads.com", "m.threads.com", "threads.net", "www.threads.net"),
    Site("TikTok", listOf("/messages", "/following", "/search"),
        "www.tiktok.com", "tiktok.com", "m.tiktok.com", "login.tiktok.com"),
    Site("Tumblr", listOf("/inbox", "/likes", "/following"),
        "www.tumblr.com", "tumblr.com", "m.tumblr.com", "accounts.tumblr.com"),
    Site("Messenger", listOf(INBOX, INBOX + "requests/", INBOX + "archived/"),
        "www.messenger.com", "messenger.com", "m.messenger.com", "www.facebook.com",
        "facebook.com", "m.facebook.com", "accountscenter.facebook.com"),
)

// Scope the fast path to Reddit pages that actually paint dark. A light
// account preference, old Reddit and login redirects can still need conversion.
internal const val REDDIT_THEME = """
    function usePageTheme() {
        const root = document.documentElement;
        const body = document.body;
        if (!root || !body) return convert();
        const page = getComputedStyle(body);
        const html = getComputedStyle(root);
        const rgb = value => /^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/.exec(value);
        const bg = rgb(page.backgroundColor) ||
            (page.backgroundColor === 'rgba(0, 0, 0, 0)' && rgb(html.backgroundColor));
        const fg = rgb(page.color);
        const brightness = m => (+m[1]*3 + +m[2]*6 + +m[3]) / 10;
        if (bg && fg && brightness(bg) < 85 && brightness(fg) > 155) return;
        convert();
    }
    if (!matchMedia('(prefers-color-scheme: dark)').matches) convert();
    else if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', usePageTheme, {once:true});
    } else usePageTheme();
"""

internal class SessionFilters(paused: Boolean, ads: Boolean, autoplay: Boolean, custom: String) {
    val enabled = !paused
    val rules = if (enabled && ads) AdRules(custom) else null
    val requireGesture = enabled && autoplay

    // Native Reader images and WebView resources must honor the same exceptions.
    fun blocks(url: Uri, verdict: Int?): Boolean = when (verdict) {
        2 -> false
        1 -> true
        else -> rules?.blocks(url.host, url.path) == true
    }

    fun readerOptions(options: JSONObject): JSONObject {
        val advanced = options.optJSONArray("advanced")
        fun hide(key: String) = enabled && advanced != null &&
            (0 until advanced.length()).any { advanced.optString(it) == key }
        return JSONObject()
            .put("allowAnimation", !requireGesture)
            .put("hideImages", hide("hide_images"))
            .put("hideVideo", hide("hide_video"))
            .put("hideComments", enabled && options.optBoolean("comments"))
            .put("hideCounts", enabled && options.optBoolean("counts"))
            .put("compact", enabled && options.optBoolean("compact"))
            .put("gray", enabled && options.optBoolean("gray"))
    }
}

@Suppress("DEPRECATION")
class BrowserActivity : Activity() {
    private var browser: PlaybackView? = null
    private var reader: FeedReader? = null
    private lateinit var readerOptions: JSONObject
    private lateinit var readerMedia: ReaderMedia
    private lateinit var readerResourceAllowed: (String, String) -> Boolean
    private var readerEnabled = false
    private var readerOverride: Boolean? = null
    private var hideHome = false
    private var hideShorts = false
    private var shortOverride: Boolean? = null
    private var pip: YouTubePip? = null
    private var stopped = false
    private var returningFromPip = false
    private var openWhenFocused: Runnable? = null
    private lateinit var toolbar: View
    @Volatile private var blocker: UBlock.Session? = null
    private var preparing = false
    private var replaceFilters: ((UBlock.Session) -> Unit)? = null
    private var customFilters = ""
    private var cosmetic = true
    private var filtering = false
    private var paused = false
    private var adblockOverride: Boolean? = null
    private lateinit var content: FrameLayout
    private lateinit var progress: ProgressBar
    private lateinit var cookies: CookieManager
    private lateinit var titleView: TextView
    private lateinit var clock: TextView
    private lateinit var notice: TextView
    private lateinit var site: Site
    private lateinit var profiles: SiteProfiles
    private var dialog: Dialog? = null
    private var profile = 1
    private var isolated = false
    private var start = 0L
    private var limit = 0L
    private var colors = JSONObject()
    private fun tone(role: String, fallback: Int) = colors.optInt(role, fallback) or Color.BLACK
    private val ink get() = tone("ink", 0x123930)
    private val accent get() = tone("accent", 0x006b50)
    private val dark get() = colors.optBoolean("dark")
    private val font by lazy { BrowserRuntime.assets(this).font }
    private fun dp(n: Int) = (n * resources.displayMetrics.density + .5f).toInt()
    private fun elapsed() = (SystemClock.elapsedRealtime() - start).coerceAtLeast(0) / 1000

    private val ticker = object : Runnable {
        override fun run() {
            val time = elapsed()
            if (limit > 0 && time >= limit) {
                finish()
                return
            }
            if (limit == 0L) return
            val secs = limit - time
            clock.text = String.format(Locale.ROOT, "%d:%02d left", secs / 60, secs % 60)
            clock.postDelayed(this, 1000 - (SystemClock.elapsedRealtime() - start) % 1000)
        }
    }

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        val session = runCatching { JSONObject(intent.getStringExtra("session") ?: "") }.getOrNull()
        val selected = session?.optInt("site", -1) ?: -1
        if (selected !in sites.indices || session == null) {
            finish()
            return
        }
        site = sites[selected]
        profiles = SiteProfiles(getSharedPreferences("profiles", MODE_PRIVATE), site)
        profile = profiles.selected
        colors = session.optJSONObject("palette") ?: JSONObject()
        start = state?.getLong("start") ?: SystemClock.elapsedRealtime()
        limit = session.optLong("minutes", 0).coerceIn(0L, 180L) * 60
        val options = session.optJSONObject("options") ?: JSONObject()
        paused = options.optBoolean("paused")
        if (state?.containsKey("reader") == true) readerOverride = state.getBoolean("reader")
        readerEnabled = site.supportsReader && (readerOverride ?: options.optBoolean("reader"))
        hideHome = !paused && options.optBoolean("feed")
        if (site.name == "Reddit" && state?.containsKey("short") == true) {
            shortOverride = state.getBoolean("short")
            options.put("short", shortOverride)
        }
        hideShorts = !paused && options.optBoolean("short")
        if (state?.containsKey("ads") == true) {
            adblockOverride = state.getBoolean("ads")
            options.put("ads", adblockOverride)
        }
        filtering = !paused && options.optBoolean("ads")
        customFilters = options.optString("custom")
        cosmetic = options.optBoolean("cosmetic", true)
        buildLayout()
        if (Build.VERSION.SDK_INT >= 33) {
            onBackInvokedDispatcher.registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT) { previous() }
        }
        // Let Android deliver the first focus event before creating a WebView.
        // A cold provider can otherwise hold the main thread through its timeout.
        openWhenFocused = Runnable {
            if (isFinishing || isDestroyed) return@Runnable
            if (!filtering) {
                openSite(options, state)
            } else {
                // Give a warm engine a chance to protect the first request.
                // On cold starts, keep the built-in filters active while
                // the sandbox compiles the lists. Never skip an explicit
                // user rule or a document-start video filter.
                preparing = true
                val startPage = Runnable {
                    if (!isFinishing && !isDestroyed && browser == null) openSite(options, state)
                }
                if (customFilters.isBlank() && site.name != "YouTube") {
                    content.postDelayed(startPage, 250L)
                }
                UBlock.prepare(applicationContext, site, customFilters, cosmetic) { session ->
                    content.removeCallbacks(startPage)
                    if (isFinishing || isDestroyed) return@prepare
                    preparing = false
                    if (browser == null) {
                        blocker = session
                        startPage.run()
                    } else if (session != null) {
                        replaceFilters?.invoke(session)
                    }
                    if (session != null) refreshFilters(false)
                }
            }
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (!hasFocus) return
        returningFromPip = false
        val open = openWhenFocused ?: return
        openWhenFocused = null
        BrowserRuntime.whenReady(this, open)
    }

    private fun openSite(options: JSONObject, state: Bundle?) {
        val index = options.optInt("landing", 4)
        val requested = site.startUrl(index, options.optString("start_path"))
        val chat = site.chatUrl(requested)
        val landing = chat ?: requested
        blocker?.origin = landing
        options.remove("start_path")
        // The feed shield always needs an unblocked exit, even from Home.
        options.put("site", site.name).put("home", site.landing(if (index == 4) 0 else index))
        val filters = SessionFilters(options.optBoolean("paused"), options.optBoolean("ads"),
            options.optBoolean("autoplay", true), options.optString("custom"))
        val darkPage = when (options.optInt("website_colors")) {
            1 -> true
            2 -> false
            else -> dark
        }
        val background = site.name == "YouTube" && options.optBoolean("background_play", true)
        val supportsPip = site.name == "YouTube" && YouTubePip.supported(this)
        val nativeGray = filters.enabled && options.optBoolean("gray") &&
            Build.VERSION.SDK_INT >= 31 && content.isHardwareAccelerated
        val facebook = site.name == "Facebook"
        // One form factor for the whole session: mobile sites get a mobile
        // UA, viewport, touch and screen; chat/desktop sites get a desktop
        // UA, viewport, mouse and 1920x1080 screen. The fingerprint script
        // and the WebView settings below must agree with the UA.
        val initialDesktop = chat != null || site.name == "Messenger" || state?.getBoolean("desktop") == true
        val script = if (filters.enabled || darkPage || facebook || background || supportsPip || site.supportsReader) {
            val bundle = BrowserRuntime.assets(this)
            options.put("controls", bundle.controlsFor(site.name))
            if (nativeGray) options.put("nativeGray", true)
            if (!darkPage && filters.enabled && options.optBoolean("gray")) {
                options.put("webContrast", bundle.webContrast)
            }
            buildString {
                append("(() => { if (window !== window.top || window.__impulseInstalled || !")
                append(org.json.JSONArray(site.origins))
                append(".includes(location.origin)) return; window.__impulseInstalled = true;\n")
                if (background) append(PLAYBACK_EVENTS)
                if (supportsPip) append(PIP_EVENTS)
                if (facebook) append(FACEBOOK_LINKS)
                // Reader can be turned on from the site menu even while filters are paused.
                if (site.supportsReader) appendLine(bundle.readerPlayer)
                if (filters.enabled) append("(${bundle.source})($options);\n")
                // Bind the bundled UMD module locally. Never expose an Android bridge,
                // change page fetch permissions or inject into third-party frames.
                if (darkPage) {
                    append("(() => {const convert = () => {const exports = {}, module = {exports};\n")
                    append(bundle.darkReader)
                    // Dark Reader installs its fixes inside shadow roots as well as the document.
                    append("\nexports.enable({brightness:100,contrast:100},")
                    append(JSONObject().put("css", ":root, :host { color-scheme: dark !important; }\n" + bundle.webContrast))
                    append(");};\n")
                    if (site.name == "Reddit") append(REDDIT_THEME) else append("convert();")
                    append("})();\n")
                }
                append("})()")
            }
        } else ""
        val fixtureFile = filesDir.resolve("fixture.html")
        val fixture = if (BuildConfig.DEBUG && fixtureFile.isFile) fixtureFile.readText() else null
        fun fixturePage(url: String) = fixture != null && (url == landing || site.readerLink(landing, url))
        if (site.supportsReader) {
            readerOptions = filters.readerOptions(options)
            readerResourceAllowed = { url, kind ->
                // Called on a loader worker. The active lists may have changed since navigation.
                fixture == null && !filters.blocks(Uri.parse(url),
                    blocker?.let { it.match(it.origin, url, kind) })
            }
            readerMedia = ReaderMedia(site) { url -> readerResourceAllowed(url, "image") }
        }

        // Let Reddit serve its own dark palette before resorting to dynamic
        // conversion of each newly inserted post and shadow root.
        val webContext = if (darkPage && site.name == "Reddit")
            ContextThemeWrapper(this, android.R.style.Theme_Material_NoActionBar) else this
        val web = PlaybackView(webContext)
        // Capture the engine's own UA before overriding it; the fingerprint
        // follows the installed System WebView on every launch.
        val fingerprintProfile = BrowserFingerprint.fromWebViewUserAgent(web.settings.userAgentString)
        // Fingerprint first, filters second: both run at document start, in
        // this order, before any site script sees the page.
        val earlyScript = if (script.isNotEmpty()) BrowserFingerprint.documentStartScript(
            fingerprintProfile, initialDesktop,
            resources.displayMetrics.widthPixels, resources.displayMetrics.heightPixels,
            BrowserRuntime.assets(this).fingerprint) + script else ""
        if (nativeGray && Build.VERSION.SDK_INT >= 31) {
            // Desaturate the composited viewport. A backdrop-filter over the page
            // forces Chromium to sample every scrolled pixel behind the overlay.
            val matrix = ColorMatrix().apply { setSaturation(0f) }
            web.setRenderEffect(RenderEffect.createColorFilterEffect(ColorMatrixColorFilter(matrix)))
        }
        browser = web
        isolated = WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)
        cookies = if (isolated) {
            profiles.purgeRemoved()
            WebViewCompat.setProfile(web, site.profileName(profile))
            WebViewCompat.getProfile(web).cookieManager
        } else {
            profile = 1
            CookieManager.getInstance()
        }
        if (supportsPip) pip = YouTubePip(this, web, options.optBoolean("auto_pip", true))
        if (background || supportsPip) web.bindPlayback(background, pip)
        // Apply the chosen form factor before the first navigation.
        BrowserFingerprint.applyTo(web, initialDesktop)
        BrowserFingerprint.acceptCookies(cookies, web)
        var desktop = initialDesktop
        fun setDesktop(enabled: Boolean) {
            if (desktop == enabled) return
            desktop = enabled
            web.settings.apply {
                useWideViewPort = enabled
                loadWithOverviewMode = enabled
                setSupportZoom(true)
                builtInZoomControls = enabled
                displayZoomControls = false
                userAgentString = BrowserFingerprint.userAgent(enabled, fingerprintProfile)
            }
        }
        web.settings.apply {
            allowFileAccess = false
            allowContentAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            mediaPlaybackRequiresUserGesture = filters.requireGesture
            blockNetworkLoads = fixture != null
        }
        // Let WebView show native confirmation dialogs. Default permission requests stay denied.
        web.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView, newProgress: Int) {
                progress.progress = newProgress
                progress.visibility = if (newProgress >= 100 || isInPictureInPictureMode) View.GONE else View.VISIBLE
            }
        }
        web.setDownloadListener { _, _, _, _, _ -> toast("Downloads are off in this browser.") }
        val early = earlyScript.isNotEmpty() && WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)
        if (early) WebViewCompat.addDocumentStartJavaScript(web, earlyScript, site.origins)
        fun cosmeticCode(): String {
            val code = blocker?.cosmeticScript.orEmpty()
            if (code.isEmpty()) return ""
            return "if (window === top && !window.__impulseCosmeticCleanup && ${org.json.JSONArray(site.origins)}.includes(location.origin)) { $code }"
        }
        fun registerCosmetics() = if (early && blocker?.cosmeticScript?.isNotEmpty() == true)
            WebViewCompat.addDocumentStartJavaScript(web, cosmeticCode(), site.origins) else null
        var registration = registerCosmetics()
        var checkOnFinish = false
        replaceFilters = { next ->
            val previous = blocker
            next.origin = previous?.origin ?: web.url?.takeIf(site::accepts) ?: landing
            next.blocked.set(previous?.blocked?.get() ?: 0)
            blocker = next
            registration?.remove()
            registration = registerCosmetics()
            checkOnFinish = early && (web.url == null || web.progress < 100)
            if (web.url?.let(site::accepts) == true) {
                reader?.beforeCosmeticUpdate()
                web.evaluateJavascript("window.__impulseCosmeticCleanup?.();\n" + cosmeticCode()) {
                    if (browser === web && web.progress == 100) web.url?.let { reader?.navigate(it) }
                }
            }
        }
        web.webViewClient = object : WebViewClient() {
            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                if (browser === view) {
                    disposeBrowser()
                    toast("The page stopped responding. Reopen the site to try again.")
                    finish()
                }
                return true
            }
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (!request.isForMainFrame) return false
                val raw = request.url.toString()
                if (fixture == null && request.method == "GET") {
                    val target = site.chatUrl(raw)
                    if (target != null && (!desktop || target != raw)) {
                        setDesktop(true)
                        view.loadUrl(target)
                        return true
                    }
                    if (desktop && facebook && target == null && site.accepts(raw) &&
                        request.hasGesture() && request.url.path == "/") setDesktop(false)
                }
                if (fixture == null && site.accepts(raw) || request.method == "GET" && fixturePage(raw)) return false
                toast("This link is outside the current site.")
                return true
            }
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                if (fixture != null && request.isForMainFrame && request.method == "GET" &&
                    fixturePage(request.url.toString())) {
                    return WebResourceResponse("text/html", "UTF-8", 200, "OK",
                        mapOf("Cache-Control" to "no-store"), ByteArrayInputStream(fixture.toByteArray()))
                }
                val blocked = when {
                    fixture != null -> true
                    request.isForMainFrame -> !site.accepts(request.url.toString())
                    else -> filters.blocks(request.url, blocker?.match(request))
                }
                if (blocked) {
                    return WebResourceResponse("text/plain", "UTF-8", 403, "Blocked", emptyMap(),
                        ByteArrayInputStream(byteArrayOf()))
                }
                return null
            }
            override fun onPageStarted(view: WebView, url: String, icon: Bitmap?) {
                reader?.hide()
                pip?.video(null)
                if (background) web.stopPlayback()
                notice.visibility = View.GONE
                if (!site.accepts(url)) {
                    view.stopLoading()
                    showError("This address is outside the current site.")
                    return
                }
                titleView.text = Uri.parse(url).host?.removePrefix("www.")
                blocker?.origin = url
                if (earlyScript.isNotEmpty() && !early) view.evaluateJavascript(earlyScript + "\n" + cosmeticCode(), null)
            }
            override fun onPageFinished(view: WebView, url: String) {
                if (!site.accepts(url)) return
                if (earlyScript.isNotEmpty() && !early) view.evaluateJavascript(earlyScript + "\n" + cosmeticCode(), null)
                if (checkOnFinish) {
                    checkOnFinish = false
                    view.evaluateJavascript(cosmeticCode(), null)
                }
                BrowserRuntime.persist(cookies)
                reader?.navigate(url)
            }
            override fun doUpdateVisitedHistory(view: WebView, url: String, isReload: Boolean) {
                if (view.progress == 100) reader?.navigate(url)
                // Facebook can swap routes with pushState without sending a request.
                if (facebook && !desktop && fixture == null) {
                    val target = site.chatUrl(url) ?: return
                    setDesktop(true)
                    view.loadUrl(target)
                }
            }
            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (request.isForMainFrame) showError("Could not load ${site.name}. Check your connection and reload.")
            }
            override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, response: WebResourceResponse) {
                if (request.isForMainFrame) showError("${site.name} returned ${response.statusCode}. Try reloading.")
            }
        }
        content.addView(web, 0, FrameLayout.LayoutParams(-1, -1))
        if (readerEnabled) reader = createReader(web)
        if (darkPage) web.setBackgroundColor(Color.rgb(24, 26, 27))
        val history = state?.takeIf { it.getInt("profile") == profile && it.getBoolean("isolated") == isolated }
        if (fixture != null || history == null || web.restoreState(history) == null) web.loadUrl(landing)
    }

    private fun createReader(web: WebView) =
        FeedReader(this, web, content, site, colors, hideHome, hideShorts, readerOptions, readerMedia,
            readerResourceAllowed) { setReader(false) }

    private fun setReader(enabled: Boolean) {
        readerOverride = enabled
        readerEnabled = enabled
        reader?.hide()
        reader = null
        val web = browser ?: return
        if (enabled) {
            reader = createReader(web)
            web.url?.let { reader?.navigate(it, manual = true) }
        }
    }

    private fun panel(
        title: String, body: View, positive: String,
        cancel: String = "Cancel", back: () -> Unit = {},
        remove: (() -> Unit)? = null, subtitle: String? = null, accept: () -> Boolean
    ) {
        dialog?.dismiss()
        val sheet = Dialog(this)
        dialog = sheet
        pip?.dialogOpen = true
        sheet.setOnDismissListener {
            if (dialog === sheet) {
                dialog = null
                pip?.dialogOpen = false
            }
        }
        sheet.requestWindowFeature(Window.FEATURE_NO_TITLE)
        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(22), dp(20), dp(18))
            background = GradientDrawable().apply {
                cornerRadius = dp(28).toFloat()
                setColor(tone("surface", 0xffffff))
            }
        }
        box.addView(label(22f).apply {
            text = title
            fontVariationSettings = "'wght' 650"
            includeFontPadding = false
            setPadding(dp(4), 0, dp(4), dp(if (subtitle == null) 18 else 4))
        })
        if (subtitle != null) box.addView(label(14f).apply {
            text = subtitle
            includeFontPadding = false
            setTextColor(tone("secondary", 0x406056))
            setPadding(dp(4), 0, dp(4), dp(14))
        })
        box.addView(body, LinearLayout.LayoutParams(-1, -2))
        val actions = LinearLayout(this).apply {
            gravity = Gravity.END or Gravity.CENTER_VERTICAL
            setPadding(0, dp(18), 0, 0)
        }
        fun button(name: String, primary: Boolean, click: () -> Unit) = label(15f).apply {
            text = name
            gravity = Gravity.CENTER
            fontVariationSettings = "'wght' 600"
            setTextColor(if (primary) tone("on_accent", 0xffffff) else accent)
            isFocusable = true
            minHeight = dp(48)
            minWidth = dp(64)
            setPadding(dp(if (primary) 18 else 10), dp(8), dp(if (primary) 18 else 10), dp(8))
            val shape = GradientDrawable().apply {
                cornerRadius = dp(26).toFloat()
                setColor(if (primary) accent else Color.TRANSPARENT)
            }
            background = RippleDrawable(android.content.res.ColorStateList.valueOf(0x33777777), shape, null)
            setOnClickListener { click() }
        }
        if (remove != null) {
            box.addView(button("Remove profile", false) { sheet.dismiss(); remove() })
        }
        if (cancel.isNotEmpty()) actions.addView(button(cancel, false) { sheet.dismiss(); back() })
        actions.addView(button(positive, true) { if (accept()) sheet.dismiss() })
        box.addView(actions)
        val scroll = ScrollView(this).apply { addView(box) }
        sheet.setContentView(scroll)
        sheet.window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
        sheet.window?.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE)
        sheet.show()
        val width = (resources.displayMetrics.widthPixels - dp(40)).coerceAtMost(dp(400))
        sheet.window?.setLayout(width, WindowManager.LayoutParams.WRAP_CONTENT)
        if (BuildConfig.DEBUG) UiAudit.observe(box, "profile")
    }

    private fun siteMenu() {
        val body = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        val time = elapsed()
        val duration = String.format(Locale.ROOT, "%d:%02d elapsed", time / 60, time % 60)
        fun action(name: String, image: Int, perform: () -> Unit) {
            body.addView(label(16f).apply {
                text = name
                minHeight = dp(56)
                gravity = Gravity.CENTER_VERTICAL
                setPadding(dp(12), dp(8), dp(12), dp(8))
                val glyph = getDrawable(image)!!.mutate().apply { setTint(ink) }
                setCompoundDrawablesRelativeWithIntrinsicBounds(glyph, null, null, null)
                compoundDrawablePadding = dp(14)
                background = RippleDrawable(android.content.res.ColorStateList.valueOf(0x33777777),
                    GradientDrawable().apply {
                        setColor(tone("soft", 0xe3efe7))
                        cornerRadius = dp(16).toFloat()
                    }, null)
                isFocusable = true
                setOnClickListener { dialog?.dismiss(); perform() }
            }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(4) })
        }
        pip?.takeIf { it.playing }?.let { player ->
            action("Picture-in-picture", R.drawable.lucide_picture_in_picture) {
                if (!player.enter()) toast("Allow picture-in-picture for Impulse in Android settings.")
            }
        }
        action("Reload", R.drawable.lucide_rotate_cw) { browser?.reload() }
        if (site.supportsReader) action(if (readerEnabled) "Reader · On" else "Reader · Off",
            R.drawable.lucide_book_open) { setReader(!readerEnabled) }
        if (site.name == "Reddit" && !paused) {
            action(if (hideShorts) "Show video posts" else "Hide video posts", R.drawable.lucide_play) {
                // Reinstall the document-start filter and Reader with the same value.
                shortOverride = !hideShorts
                recreate()
            }
        }
        action("Profiles · " + profiles.name(profile), R.drawable.lucide_user) { chooseProfile() }
        if (!paused) action(if (filtering) "Adblock · On" else "Adblock · Off",
            if (filtering) R.drawable.lucide_shield_check else R.drawable.lucide_shield_off) { filterStatus() }
        panel(site.name, body, "Done", cancel = "", subtitle = duration) { true }
    }

    private fun chooseProfile() {
        if (!isolated) {
            toast("Update Android System WebView to use separate profiles.")
            return
        }
        val list = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        for (id in profiles.ids) {
            val name = profiles.name(id)
            val row = LinearLayout(this).apply {
                gravity = Gravity.CENTER_VERTICAL
                setPadding(dp(12), dp(2), dp(12), dp(2))
                background = GradientDrawable().apply {
                    cornerRadius = dp(18).toFloat()
                    setColor(if (id == profile) tone("highlight", 0xc2f1d9) else tone("surface", 0xffffff))
                }
            }
            row.addView(label(16f).apply {
                text = name
                if (id == profile) {
                    val check = getDrawable(R.drawable.lucide_check)!!.mutate()
                    check.setTint(ink)
                    setCompoundDrawablesRelativeWithIntrinsicBounds(check, null, null, null)
                    compoundDrawablePadding = dp(8)
                }
                contentDescription = if (id == profile) "$name, current profile" else "Switch to $name"
                minHeight = dp(52)
                gravity = Gravity.CENTER_VERTICAL
                setPadding(dp(10), 0, dp(6), 0)
                isFocusable = true
                setOnClickListener {
                    dialog?.dismiss()
                    if (id != profile) {
                        profiles.select(id)
                        recreate()
                    }
                }
            }, LinearLayout.LayoutParams(0, -2, 1f))
            row.addView(icon("Edit $name", R.drawable.lucide_pencil) { editProfile(id) })
            list.addView(row)
        }
        panel("${site.name} profiles", list, "Add profile", cancel = "Done") {
            editProfile(profiles.next)
            true
        }
    }

    private fun editProfile(id: Int) {
        val adding = id == profiles.next
        val input = EditText(this).apply {
            typeface = font
            hint = "Profile name"
            contentDescription = "Profile name"
            setSingleLine()
            filters = arrayOf(android.text.InputFilter.LengthFilter(32))
            setText(profiles.name(id))
            selectAll()
            setTextColor(ink)
            setHintTextColor(tone("secondary", 0x406056))
            background = GradientDrawable().apply {
                cornerRadius = dp(16).toFloat()
                setColor(tone("soft", 0xe3efe7))
                setStroke(dp(1), accent)
            }
            setPadding(dp(16), dp(14), dp(16), dp(14))
        }
        val body = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            addView(label(14f).apply {
                text = "${site.name} profile name"
                setTextColor(accent)
                setPadding(dp(4), 0, 0, dp(8))
            })
            addView(input, LinearLayout.LayoutParams(-1, -2))
        }
        panel(if (adding) "Add profile" else "Edit profile", body, "Save",
            back = ::chooseProfile,
            remove = if (adding || profiles.ids.size < 2) null else ({ confirmRemoval(id) })) {
            val name = input.text.toString().trim()
            when {
                name.isBlank() -> input.error = "Enter a name"
                profiles.ids.any { it != id && profiles.name(it).equals(name, true) } ->
                    input.error = "Choose a different name"
                else -> {
                    profiles.save(id, name)
                    if (adding) recreate() else chooseProfile()
                    return@panel true
                }
            }
            false
        }
    }

    private fun confirmRemoval(id: Int) {
        val message = label(16f).apply {
            text = "This removes the local ${site.name} sign-in, cookies and site data for this profile. Your online account stays intact. Cleanup may finish the next time Impulse starts."
        }
        panel("Remove ${profiles.name(id)}?", message, "Remove", back = ::chooseProfile) {
            profiles.remove(id)
            if (id == profile) recreate() else {
                profiles.purgeRemoved()
                chooseProfile()
            }
            true
        }
    }

    private fun label(size: Float) = TextView(this).apply {
        typeface = font
        textSize = size
        setTextColor(ink)
    }

    private fun buildLayout() {
        val mint = tone("soft", 0xe3efe7)
        window.statusBarColor = mint
        window.navigationBarColor = mint
        window.decorView.systemUiVisibility = if (dark) 0 else View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or
            View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
        if (Build.VERSION.SDK_INT >= 30) window.setDecorFitsSystemWindows(false)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(mint)
            if (Build.VERSION.SDK_INT >= 30) setOnApplyWindowInsetsListener { view, insets ->
                val safe = insets.getInsets(WindowInsets.Type.systemBars() or
                    WindowInsets.Type.displayCutout() or WindowInsets.Type.ime())
                if (isInPictureInPictureMode) view.setPadding(0, 0, 0, 0)
                else view.setPadding(safe.left, safe.top, safe.right, safe.bottom)
                WindowInsets.CONSUMED
            }
        }
        titleView = label(16f).apply {
            text = site.name
            includeFontPadding = false
            fontVariationSettings = "'wght' 600"
            setSingleLine()
            ellipsize = TextUtils.TruncateAt.MIDDLE
        }
        clock = label(12f).apply {
            includeFontPadding = false
            setTextColor(tone("secondary", 0x406056))
            fontFeatureSettings = "tnum"
        }
        val bar = LinearLayout(this).apply {
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(4), dp(4), dp(8), dp(4))
            addView(icon("Back", R.drawable.lucide_arrow_left) { previous() })
            addView(LinearLayout(context).apply {
                orientation = LinearLayout.VERTICAL
                setPaddingRelative(dp(4), 0, dp(4), 0)
                addView(titleView)
                if (limit > 0) addView(clock, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(2) })
            }, LinearLayout.LayoutParams(0, -2, 1f))
            addView(icon("Site menu", R.drawable.lucide_ellipsis) { siteMenu() })
            addView(icon("End session", R.drawable.lucide_x) { finish() })
        }
        notice = label(15f).apply {
            setPadding(dp(16), dp(12), dp(16), dp(12))
            setTextColor(Color.BLACK)
            setBackgroundColor(Color.rgb(255, 229, 186))
            visibility = View.GONE
        }
        toolbar = bar
        root.addView(bar)
        if (BuildConfig.DEBUG) UiAudit.observe(bar, "toolbar")
        root.addView(notice)
        progress = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
            progressTintList = android.content.res.ColorStateList.valueOf(ink)
            progress = 5
        }
        content = FrameLayout(this).apply {
            addView(this@BrowserActivity.progress, FrameLayout.LayoutParams(-1, dp(4), Gravity.TOP))
        }
        root.addView(content, LinearLayout.LayoutParams(-1, 0, 1f))
        setContentView(root)
    }

    private fun icon(name: String, drawable: Int, action: () -> Unit): View {
        return ImageButton(this).apply {
            setImageResource(drawable)
            setColorFilter(ink)
            contentDescription = name
            isFocusable = true
            layoutParams = LinearLayout.LayoutParams(dp(48), dp(48))
            val circle = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(Color.TRANSPARENT)
            }
            // Keep the full 48 dp touch target around a smaller visible circle.
            background = InsetDrawable(RippleDrawable(
                android.content.res.ColorStateList.valueOf(0x33182D25),
                circle, GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(Color.WHITE) }
            ), dp(5))
            setOnClickListener { action() }
        }
    }

    private fun refreshFilters(manual: Boolean) {
        UBlock.update(applicationContext, manual) { failures ->
            if (isDestroyed || isFinishing) return@update
            if (!UBlock.dirty && !manual) return@update
            UBlock.prepare(applicationContext, site, customFilters, cosmetic) { next ->
                if (isDestroyed || isFinishing) return@prepare
                if (next != null) replaceFilters?.invoke(next)
                if (manual) toast(when {
                    next == null -> "Could not apply new filters."
                    failures > 0 -> "Filters applied. Kept saved copies for $failures lists."
                    else -> "All seven lists are up to date."
                })
            }
        }
    }

    private fun filterStatus() {
        val session = blocker
        val summary = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            addView(label(17f).apply {
                text = site.name + if (filtering) " · On" else " · Off"
                fontVariationSettings = "'wght' 650"
                setPadding(dp(4), 0, dp(4), dp(10))
            })
            if (filtering) addView(label(16f).apply {
                setPadding(dp(4), 0, dp(4), dp(12))
                text = when {
                    session == null && preparing -> "Built-in filters are active while lists load."
                    session == null -> "Built-in filters are active. The WebView sandbox is unavailable."
                    else -> "%,d requests blocked this session\n%,d network rules\nCosmetic filtering %s".format(
                        session.blocked.get(), session.count, if (session.cosmeticScript.isEmpty()) "off" else "on")
                }
            })
            if (session != null) addView(label(16f).apply {
                text = if (UBlock.updating) "Updating lists…" else "Update lists"
                gravity = Gravity.CENTER
                minHeight = dp(48)
                isFocusable = true
                background = GradientDrawable().apply {
                    setColor(tone("soft", 0xe3efe7))
                    cornerRadius = dp(20).toFloat()
                }
                setOnClickListener {
                    dialog?.dismiss()
                    if (UBlock.updating) toast("Already checking for updates.")
                    else {
                        toast("Checking seven filter lists…")
                        refreshFilters(true)
                    }
                }
            }, LinearLayout.LayoutParams(-1, -2))
            addView(label(15f).apply {
                setPadding(dp(4), dp(14), dp(4), 0)
                text = "Changing Adblock reloads this page and saves your choice for ${site.name}."
            })
        }
        panel("Adblock", summary, if (filtering) "Turn off" else "Turn on", cancel = "Close") {
            // Rebuild the WebView so old document-start hooks and request rules go away together.
            adblockOverride = !filtering
            recreate()
            true
        }
    }

    private fun showError(message: String) {
        notice.text = message
        notice.visibility = View.VISIBLE
    }
    private fun toast(message: String) = Toast.makeText(this, message, Toast.LENGTH_SHORT).show()

    private fun previous() {
        if (reader?.handleBack() == true) return
        val web = browser
        if (web != null && web.canGoBack()) web.goBack() else finish()
    }

    @Deprecated("For Android versions below 13")
    override fun onBackPressed() = previous()

    override fun onSaveInstanceState(state: Bundle) {
        readerOverride?.let { state.putBoolean("reader", it) }
        shortOverride?.let { state.putBoolean("short", it) }
        adblockOverride?.let { state.putBoolean("ads", it) }
        state.putLong("start", start)
        state.putInt("profile", profile)
        state.putBoolean("isolated", isolated)
        state.putBoolean("desktop", browser?.settings?.useWideViewPort == true)
        if (::profiles.isInitialized && profiles.selected == profile) browser?.saveState(state)
        super.onSaveInstanceState(state)
    }

    override fun onUserLeaveHint() {
        super.onUserLeaveHint()
        pip?.leaving()
    }

    override fun onPictureInPictureModeChanged(pinned: Boolean, config: android.content.res.Configuration) {
        super.onPictureInPictureModeChanged(pinned, config)
        val player = pip ?: return
        returningFromPip = !pinned && !hasWindowFocus()
        if (pinned) {
            dialog?.dismiss()
            progress.visibility = View.GONE
            notice.visibility = View.GONE
            browser?.onResume()
        }
        toolbar.visibility = if (pinned) View.GONE else View.VISIBLE
        (toolbar.parent as View).requestApplyInsets()
        if (pinned) reader?.pictureInPicture(true)
        player.modeChanged(pinned)
        if (!pinned) reader?.pictureInPicture(false)
        finishDismissedPlayer()
    }

    // Android can dismiss PiP by moving the activity to the back, leaving
    // audio and the session timer running. Stop and mode exit can arrive in
    // either order. Expansion resumes the activity instead.
    private fun finishDismissedPlayer() {
        if (returningFromPip && stopped && !isChangingConfigurations && !isFinishing) {
            browser?.stopPlayback()
            finish()
        }
    }

    override fun onStart() {
        super.onStart()
        stopped = false
        pip?.started()
    }

    override fun onResume() {
        super.onResume()
        returningFromPip = false
        pip?.resumed()
        if (::clock.isInitialized) {
            browser?.onResume()
            clock.removeCallbacks(ticker)
            ticker.run()
        }
    }

    override fun onPause() {
        reader?.pause()
        if (::clock.isInitialized) {
            // Home can pause the activity before Android reports PiP entry.
            // Only suspend a playing WebView once it is actually hidden.
            pip?.prepare()
            if (pip == null) browser?.takeUnless { it.started }?.onPause()
            if (::cookies.isInitialized) BrowserRuntime.persist(cookies)
            clock.removeCallbacks(ticker)
            if (limit > 0 && !isFinishing) {
                clock.postDelayed(ticker, ((limit - elapsed()) * 1000).coerceAtLeast(0L))
            }
        }
        super.onPause()
    }

    override fun onStop() {
        pip?.stopped()
        stopped = true
        finishDismissedPlayer()
        if (pip != null && !isInPictureInPictureMode) browser?.takeUnless { it.started }?.onPause()
        super.onStop()
    }

    override fun finish() {
        if (start > 0) {
            val result = Intent().putExtra("elapsed", elapsed())
            readerOverride?.let { result.putExtra("reader", it) }
            shortOverride?.let { result.putExtra("short", it) }
            adblockOverride?.let { result.putExtra("ads", it) }
            setResult(RESULT_OK, result)
        }
        super.finish()
    }

    private fun disposeBrowser() {
        val web = browser ?: return
        reader?.hide()
        reader = null
        browser = null
        pip?.dispose()
        pip = null
        replaceFilters = null
        web.stopPlayback()
        content.removeView(web)
        web.destroy()
    }

    override fun onDestroy() {
        if (::clock.isInitialized) clock.removeCallbacks(ticker)
        dialog?.dismiss()
        disposeBrowser()
        super.onDestroy()
    }
}
