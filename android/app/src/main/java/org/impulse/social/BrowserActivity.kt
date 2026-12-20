package org.impulse.social

import android.app.Activity
import android.app.AlertDialog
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
    fun blocks(host: String?): Boolean {
        var domain = host?.lowercase(Locale.ROOT)?.trimEnd('.') ?: return false
        while (domain.isNotEmpty()) {
            if (domain in domains) return true
            domain = domain.substringAfter('.', "")
        }
        return false
    }
}

internal class Site(val name: String, paths: List<String>, vararg allowed: String) {
    private val hosts = allowed.toSet()
    // Only a numeric index comes from preferences. The URL always comes from this catalog.
    val destinations = paths.map { if (it.startsWith('/')) "https://${allowed.first()}$it" else it }
    fun landing(index: Int) = destinations.getOrElse(index) { destinations.first() }
    fun accepts(raw: String): Boolean = runCatching {
        val uri = URI(raw)
        uri.scheme == "https" && uri.host in hosts && uri.rawUserInfo == null &&
            (uri.port == -1 || uri.port == 443)
    }.getOrDefault(false)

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
        "www.messenger.com", "messenger.com"),
    Site("Pinterest", listOf("/search/pins/", "/news/", "/messages/"),
        "www.pinterest.com", "pinterest.com", "m.pinterest.com"),
    Site("Threads", listOf("/search", "/activity", "/saved"),
        "www.threads.com", "threads.com", "m.threads.com", "threads.net", "www.threads.net"),
    Site("TikTok", listOf("/messages", "/following", "/search"),
        "www.tiktok.com", "tiktok.com", "m.tiktok.com", "login.tiktok.com"),
    Site("Tumblr", listOf("/inbox", "/likes", "/following"),
        "www.tumblr.com", "tumblr.com", "m.tumblr.com", "accounts.tumblr.com"),
    Site("Messenger", listOf("/", "/requests/", "/archived/"),
        "www.messenger.com", "messenger.com", "m.messenger.com", "www.facebook.com",
        "facebook.com", "m.facebook.com", "accountscenter.facebook.com"),
)

internal class SessionFilters(paused: Boolean, ads: Boolean, autoplay: Boolean, custom: String) {
    val enabled = !paused
    val rules = if (enabled && ads) AdRules(custom) else null
    val requireGesture = enabled && autoplay
}

@Suppress("DEPRECATION")
class BrowserActivity : Activity() {
    private var browser: WebView? = null
    private lateinit var content: FrameLayout
    private lateinit var progress: ProgressBar
    private lateinit var cookies: CookieManager
    private lateinit var titleView: TextView
    private lateinit var clock: TextView
    private lateinit var notice: TextView
    private lateinit var site: Site
    private val profiles by lazy { getSharedPreferences("profiles", MODE_PRIVATE) }
    private var profile = 1
    private var isolated = false
    private lateinit var profileButton: TextView
    private var start = 0L
    private var limit = 0L
    private val ink = Color.rgb(15, 57, 47)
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
            val secs = if (limit > 0) limit - time else time
            clock.text = String.format(Locale.ROOT, "%d:%02d %s", secs / 60, secs % 60,
                if (limit > 0) "left" else "elapsed")
            clock.postDelayed(this, 1000 - (SystemClock.elapsedRealtime() - start) % 1000)
        }
    }

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        // Ranchu can block the whole window in eglSwapBuffers. A software WebView
        // layer alone still uses that path. Opt other devices in before attaching views.
        if (Build.HARDWARE != "ranchu") {
            window.addFlags(WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED)
        }
        val session = runCatching { JSONObject(intent.getStringExtra("session") ?: "") }.getOrNull()
        val selected = session?.optInt("site", -1) ?: -1
        if (selected !in sites.indices || session == null) {
            finish()
            return
        }
        site = sites[selected]
        profile = profiles.getInt(site.name, 1)
        start = state?.getLong("start") ?: SystemClock.elapsedRealtime()
        limit = session.optLong("minutes", 0).coerceIn(0L, 180L) * 60
        val options = session.optJSONObject("options") ?: JSONObject()
        buildLayout()
        if (Build.VERSION.SDK_INT >= 33) {
            onBackInvokedDispatcher.registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT) { previous() }
        }
        // Give the native toolbar a frame before Chromium attaches the site profile.
        content.viewTreeObserver.addOnPreDrawListener(object : ViewTreeObserver.OnPreDrawListener {
            override fun onPreDraw(): Boolean {
                content.viewTreeObserver.removeOnPreDrawListener(this)
                content.post {
                    if (!isFinishing && !isDestroyed) openSite(options, state)
                }
                return true
            }
        })
    }

    private fun openSite(options: JSONObject, state: Bundle?) {
        val landing = site.landing(options.optInt("landing", 0))
        options.put("site", site.name).put("home", landing)
        val filters = SessionFilters(options.optBoolean("paused"), options.optBoolean("ads"),
            options.optBoolean("autoplay", true), options.optString("custom"))
        val script = if (filters.enabled) {
            val bundle = BrowserRuntime.assets(this)
            options.put("controls", bundle.controlsFor(site.name))
            val source = bundle.source
            """
                (() => {
                    if (window !== window.top || window.__impulseInstalled ||
                        !${org.json.JSONArray(site.origins)}.includes(location.origin)) return;
                    window.__impulseInstalled = true;
                    ($source)($options);
                })()
            """.trimIndent()
        } else ""
        val fixtureFile = filesDir.resolve("fixture.html")
        val fixture = if (BuildConfig.DEBUG && fixtureFile.isFile) fixtureFile.readText() else null

        val web = WebView(this)
        browser = web
        isolated = WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)
        cookies = if (isolated) {
            WebViewCompat.setProfile(web, site.profileName(profile))
            WebViewCompat.getProfile(web).cookieManager
        } else {
            profile = 1
            CookieManager.getInstance()
        }
        profileButton.text = profile.toString()
        profileButton.contentDescription = "Switch ${site.name} profile, currently $profile"
        profileButton.isEnabled = true
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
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
                progress.visibility = if (newProgress >= 100) View.GONE else View.VISIBLE
            }
        }
        web.setDownloadListener { _, _, _, _, _ -> toast("Downloads are off in this browser.") }
        val early = filters.enabled && WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)
        if (early) WebViewCompat.addDocumentStartJavaScript(web, script, site.origins)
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
                if (fixture == null && site.accepts(request.url.toString())) return false
                toast("This link is outside the current site.")
                return true
            }
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                if (fixture != null && request.isForMainFrame && request.url.toString() == landing) {
                    return WebResourceResponse("text/html", "UTF-8", 200, "OK",
                        mapOf("Cache-Control" to "no-store"), ByteArrayInputStream(fixture.toByteArray()))
                }
                if (fixture != null || (request.isForMainFrame && !site.accepts(request.url.toString())) ||
                    (!request.isForMainFrame && filters.rules?.blocks(request.url.host) == true)) {
                    return WebResourceResponse("text/plain", "UTF-8", 403, "Blocked", emptyMap(),
                        ByteArrayInputStream(byteArrayOf()))
                }
                return null
            }
            override fun onPageStarted(view: WebView, url: String, icon: Bitmap?) {
                notice.visibility = View.GONE
                if (!site.accepts(url)) {
                    view.stopLoading()
                    showError("This address is outside the current site.")
                    return
                }
                titleView.text = Uri.parse(url).host?.removePrefix("www.")
                if (filters.enabled && !early) view.evaluateJavascript(script, null)
            }
            override fun onPageFinished(view: WebView, url: String) {
                if (!site.accepts(url)) return
                if (filters.enabled && !early) view.evaluateJavascript(script, null)
                BrowserRuntime.persist(cookies)
            }
            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (request.isForMainFrame) showError("Could not load ${site.name}. Check your connection and reload.")
            }
            override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, response: WebResourceResponse) {
                if (request.isForMainFrame) showError("${site.name} returned ${response.statusCode}. Try reloading.")
            }
        }
        content.addView(web, 0, FrameLayout.LayoutParams(-1, -1))
        val history = state?.takeIf { it.getInt("profile") == profile && it.getBoolean("isolated") == isolated }
        if (fixture != null || history == null || web.restoreState(history) == null) web.loadUrl(landing)
    }

    private fun chooseProfile() {
        if (!isolated) {
            toast("Update Android System WebView to use separate profiles.")
            return
        }
        val countKey = "${site.name}.count"
        val count = profiles.getInt(countKey, 1)
        fun switchTo(number: Int) {
            if (number == profile) return
            profiles.edit().putInt(site.name, number).putInt(countKey, maxOf(count, number)).apply()
            // Recreate the window so no history, pending requests or dialogs cross accounts.
            recreate()
        }
        AlertDialog.Builder(this)
            .setTitle("${site.name} profiles")
            .setSingleChoiceItems(Array(count) { "Profile ${it + 1}" }, profile - 1) { dialog, index ->
                dialog.dismiss()
                switchTo(index + 1)
            }
            .setPositiveButton("Add profile") { _, _ -> switchTo(count + 1) }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun label(size: Float) = TextView(this).apply {
        typeface = font
        textSize = size
        setTextColor(ink)
    }

    private fun buildLayout() {
        val mint = Color.rgb(225, 243, 234)
        window.statusBarColor = mint
        window.navigationBarColor = mint
        window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or
            View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
        if (Build.VERSION.SDK_INT >= 30) window.setDecorFitsSystemWindows(false)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(mint)
            if (Build.VERSION.SDK_INT >= 30) setOnApplyWindowInsetsListener { view, insets ->
                val safe = insets.getInsets(WindowInsets.Type.systemBars() or
                    WindowInsets.Type.displayCutout() or WindowInsets.Type.ime())
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom)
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
            setTextColor(Color.rgb(66, 96, 85))
            fontFeatureSettings = "tnum"
        }
        val bar = LinearLayout(this).apply {
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(4), dp(4), dp(8), dp(4))
            addView(icon("Back") { previous() })
            addView(LinearLayout(context).apply {
                orientation = LinearLayout.VERTICAL
                setPaddingRelative(dp(4), 0, dp(4), 0)
                addView(titleView)
                addView(clock, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(2) })
            }, LinearLayout.LayoutParams(0, -2, 1f))
            profileButton = label(15f).apply {
                text = profile.toString()
                gravity = Gravity.CENTER
                includeFontPadding = false
                fontVariationSettings = "'wght' 650"
                background = InsetDrawable(GradientDrawable().apply {
                    shape = GradientDrawable.OVAL
                    setColor(Color.rgb(198, 229, 217))
                }, dp(8))
                isEnabled = false
                isFocusable = true
                setOnClickListener { chooseProfile() }
            }
            addView(profileButton, LinearLayout.LayoutParams(dp(48), dp(48)))
            addView(icon("Reload") { browser?.reload() })
            addView(icon("End session") { finish() })
        }
        notice = label(15f).apply {
            setPadding(dp(16), dp(12), dp(16), dp(12))
            setBackgroundColor(Color.rgb(255, 229, 186))
            visibility = View.GONE
        }
        root.addView(bar)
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

    private fun icon(name: String, action: () -> Unit): View {
        val close = name == "End session"
        val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = if (close) Color.WHITE else ink
            style = Paint.Style.STROKE
            strokeWidth = 2f
            strokeCap = Paint.Cap.ROUND
            strokeJoin = Paint.Join.ROUND
        }
        return object : View(this) {
            override fun onDraw(canvas: Canvas) {
                canvas.save()
                canvas.scale(width / 48f, height / 48f)
                with(canvas) {
                    when (name) {
                        "Back" -> {
                            drawLine(15f,24f,33f,24f,paint)
                            drawLine(15f,24f,23f,16f,paint)
                            drawLine(15f,24f,23f,32f,paint)
                        }
                        "Reload" -> {
                            drawArc(15f,15f,33f,33f,12f,306f,false,paint)
                            drawLine(31f,12f,31f,18f,paint)
                            drawLine(31f,18f,25f,18f,paint)
                        }
                        else -> {
                            drawLine(18f,18f,30f,30f,paint)
                            drawLine(18f,30f,30f,18f,paint)
                        }
                    }
                }
                canvas.restore()
            }
        }.apply {
            contentDescription = name
            isFocusable = true
            layoutParams = LinearLayout.LayoutParams(dp(48), dp(48))
            val circle = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(if (close) Color.rgb(0, 105, 81) else Color.TRANSPARENT)
            }
            // Keep the full 48 dp touch target around a smaller visible circle.
            background = InsetDrawable(RippleDrawable(
                android.content.res.ColorStateList.valueOf(0x33182D25),
                circle, GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(Color.WHITE) }
            ), dp(5))
            setOnClickListener { action() }
        }
    }

    private fun showError(message: String) {
        notice.text = message
        notice.visibility = View.VISIBLE
    }
    private fun toast(message: String) = Toast.makeText(this, message, Toast.LENGTH_SHORT).show()

    private fun previous() {
        val web = browser
        if (web != null && web.canGoBack()) web.goBack() else finish()
    }

    @Deprecated("For Android versions below 13")
    override fun onBackPressed() = previous()

    override fun onSaveInstanceState(state: Bundle) {
        state.putLong("start", start)
        state.putInt("profile", profile)
        state.putBoolean("isolated", isolated)
        if (profiles.getInt(site.name, 1) == profile) browser?.saveState(state)
        super.onSaveInstanceState(state)
    }

    override fun onResume() {
        super.onResume()
        if (::clock.isInitialized) {
            browser?.onResume()
            clock.removeCallbacks(ticker)
            ticker.run()
        }
    }

    override fun onPause() {
        if (::clock.isInitialized) {
            browser?.onPause()
            if (::cookies.isInitialized) BrowserRuntime.persist(cookies)
            clock.removeCallbacks(ticker)
            if (limit > 0 && !isFinishing) {
                clock.postDelayed(ticker, ((limit - elapsed()) * 1000).coerceAtLeast(0L))
            }
        }
        super.onPause()
    }

    override fun finish() {
        if (start > 0) setResult(RESULT_OK, Intent().putExtra("elapsed", elapsed()))
        super.finish()
    }

    private fun disposeBrowser() {
        val web = browser ?: return
        browser = null
        content.removeView(web)
        web.destroy()
    }

    override fun onDestroy() {
        if (::clock.isInitialized) clock.removeCallbacks(ticker)
        disposeBrowser()
        super.onDestroy()
    }
}
