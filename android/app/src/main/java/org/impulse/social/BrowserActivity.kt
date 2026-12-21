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

internal class SessionFilters(paused: Boolean, ads: Boolean, autoplay: Boolean, custom: String) {
    val enabled = !paused
    val rules = if (enabled && ads) AdRules(custom) else null
    val requireGesture = enabled && autoplay
}

@Suppress("DEPRECATION")
class BrowserActivity : Activity() {
    private var browser: PlaybackView? = null
    @Volatile private var blocker: UBlock.Session? = null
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
    private lateinit var profileButton: TextView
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
            val secs = if (limit > 0) limit - time else time
            clock.text = String.format(Locale.ROOT, "%d:%02d %s", secs / 60, secs % 60,
                if (limit > 0) "left" else "elapsed")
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
        // Use the video compositor for YouTube. Keep other emulator windows
        // on the software path because Ranchu can block in eglSwapBuffers.
        if (Build.HARDWARE != "ranchu" || site.name == "YouTube") {
            window.addFlags(WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED)
        }
        profiles = SiteProfiles(getSharedPreferences("profiles", MODE_PRIVATE), site)
        profile = profiles.selected
        colors = session.optJSONObject("palette") ?: JSONObject()
        start = state?.getLong("start") ?: SystemClock.elapsedRealtime()
        limit = session.optLong("minutes", 0).coerceIn(0L, 180L) * 60
        val options = session.optJSONObject("options") ?: JSONObject()
        paused = options.optBoolean("paused")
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
        // Give the native toolbar a frame before Chromium attaches the site profile.
        content.viewTreeObserver.addOnPreDrawListener(object : ViewTreeObserver.OnPreDrawListener {
            override fun onPreDraw(): Boolean {
                content.viewTreeObserver.removeOnPreDrawListener(this)
                content.post {
                    if (isFinishing || isDestroyed) return@post
                    if (!filtering) {
                        openSite(options, state)
                    } else {
                        progress.isIndeterminate = true
                        titleView.text = "Preparing filters"
                        UBlock.prepare(applicationContext, site, customFilters, cosmetic) { session ->
                            if (isFinishing || isDestroyed) return@prepare
                            blocker = session
                            progress.isIndeterminate = false
                            titleView.text = site.name
                            openSite(options, state)
                            if (session != null) refreshFilters(false)
                        }
                    }
                }
                return true
            }
        })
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
        val facebook = site.name == "Facebook"
        val script = if (filters.enabled || darkPage || facebook || background) {
            val bundle = BrowserRuntime.assets(this)
            options.put("controls", bundle.controlsFor(site.name))
            if (!darkPage && filters.enabled && options.optBoolean("gray")) {
                options.put("fieldContrast", bundle.fieldContrast)
            }
            buildString {
                append("(() => { if (window !== window.top || window.__impulseInstalled || !")
                append(org.json.JSONArray(site.origins))
                append(".includes(location.origin)) return; window.__impulseInstalled = true;\n")
                if (background) append(PLAYBACK_EVENTS)
                if (facebook) append(FACEBOOK_LINKS)
                if (filters.enabled) append("(${bundle.source})($options);\n")
                // Bind the bundled UMD module locally. Never expose an Android bridge,
                // change page fetch permissions or inject into third-party frames.
                if (darkPage) {
                    append("(() => {const exports = {}, module = {exports};\n")
                    append(bundle.darkReader)
                    // Dark Reader installs its fixes inside shadow roots as well as the document.
                    append("\nexports.enable({brightness:100,contrast:100},")
                    append(JSONObject().put("css", ":root, :host { color-scheme: dark !important; }\n" + bundle.fieldContrast))
                    append(");})();\n")
                }
                append("})()")
            }
        } else ""
        val fixtureFile = filesDir.resolve("fixture.html")
        val fixture = if (BuildConfig.DEBUG && fixtureFile.isFile) fixtureFile.readText() else null

        val web = PlaybackView(this)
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
        updateProfileButton()
        if (background) web.bindPlayback()
        val mobileAgent = web.settings.userAgentString
        var desktop = false
        fun setDesktop(enabled: Boolean) {
            if (desktop == enabled) return
            desktop = enabled
            web.settings.apply {
                useWideViewPort = enabled
                loadWithOverviewMode = enabled
                setSupportZoom(true)
                builtInZoomControls = enabled
                displayZoomControls = false
                userAgentString = if (enabled) desktopAgent(mobileAgent) else mobileAgent
            }
        }
        setDesktop(chat != null || site.name == "Messenger" || state?.getBoolean("desktop") == true)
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
        val early = script.isNotEmpty() && WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)
        if (early) WebViewCompat.addDocumentStartJavaScript(web, script, site.origins)
        fun cosmeticCode(): String {
            val code = blocker?.cosmeticScript.orEmpty()
            if (code.isEmpty()) return ""
            return "if (window === top && ${org.json.JSONArray(site.origins)}.includes(location.origin)) { $code }"
        }
        fun registerCosmetics() = if (early && blocker?.cosmeticScript?.isNotEmpty() == true)
            WebViewCompat.addDocumentStartJavaScript(web, cosmeticCode(), site.origins) else null
        var registration = registerCosmetics()
        replaceFilters = { next ->
            val previous = blocker
            next.origin = previous?.origin ?: landing
            next.blocked.set(previous?.blocked?.get() ?: 0)
            blocker = next
            registration?.remove()
            registration = registerCosmetics()
            if (web.url?.let(site::accepts) == true) {
                web.evaluateJavascript("window.__impulseCosmeticCleanup?.();\n" + cosmeticCode(), null)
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
                if (fixture == null && site.accepts(raw)) return false
                toast("This link is outside the current site.")
                return true
            }
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                if (fixture != null && request.isForMainFrame && request.url.toString() == landing) {
                    return WebResourceResponse("text/html", "UTF-8", 200, "OK",
                        mapOf("Cache-Control" to "no-store"), ByteArrayInputStream(fixture.toByteArray()))
                }
                val verdict = if (fixture == null && !request.isForMainFrame) blocker?.match(request) else null
                if (verdict == 2) return null
                if (fixture != null || (request.isForMainFrame && !site.accepts(request.url.toString())) ||
                    verdict == 1 || (!request.isForMainFrame && filters.rules?.blocks(request.url.host, request.url.path) == true)) {
                    return WebResourceResponse("text/plain", "UTF-8", 403, "Blocked", emptyMap(),
                        ByteArrayInputStream(byteArrayOf()))
                }
                return null
            }
            override fun onPageStarted(view: WebView, url: String, icon: Bitmap?) {
                if (background) web.stopPlayback()
                notice.visibility = View.GONE
                if (!site.accepts(url)) {
                    view.stopLoading()
                    showError("This address is outside the current site.")
                    return
                }
                titleView.text = Uri.parse(url).host?.removePrefix("www.")
                blocker?.origin = url
                if (script.isNotEmpty() && !early) view.evaluateJavascript(script + "\n" + cosmeticCode(), null)
            }
            override fun onPageFinished(view: WebView, url: String) {
                if (!site.accepts(url)) return
                if (script.isNotEmpty() && !early) view.evaluateJavascript(script + "\n" + cosmeticCode(), null)
                BrowserRuntime.persist(cookies)
            }
            override fun doUpdateVisitedHistory(view: WebView, url: String, isReload: Boolean) {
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
        if (darkPage) web.setBackgroundColor(Color.rgb(24, 26, 27))
        val history = state?.takeIf { it.getInt("profile") == profile && it.getBoolean("isolated") == isolated }
        if (fixture != null || history == null || web.restoreState(history) == null) web.loadUrl(landing)
    }

    private fun updateProfileButton() {
        val name = profiles.name(profile)
        profileButton.text = if (!isolated || name == "Profile $profile") profile.toString()
            else name.substring(0, name.offsetByCodePoints(0, 1)).uppercase(Locale.ROOT)
        profileButton.contentDescription = "Switch ${site.name} profile, currently $name"
        profileButton.tooltipText = name
    }

    private fun panel(
        title: String, body: View, positive: String,
        cancel: String = "Cancel", back: () -> Unit = {},
        remove: (() -> Unit)? = null, accept: () -> Boolean
    ) {
        dialog?.dismiss()
        val sheet = Dialog(this)
        dialog = sheet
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
            setPadding(dp(4), 0, dp(4), dp(18))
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
        actions.addView(button(cancel, false) { sheet.dismiss(); back() })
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
                    if (adding) recreate() else {
                        updateProfileButton()
                        chooseProfile()
                    }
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
                addView(clock, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(2) })
            }, LinearLayout.LayoutParams(0, -2, 1f))
            profileButton = label(15f).apply {
                text = profile.toString()
                gravity = Gravity.CENTER
                includeFontPadding = false
                fontVariationSettings = "'wght' 650"
                background = InsetDrawable(GradientDrawable().apply {
                    shape = GradientDrawable.OVAL
                    setColor(tone("highlight", 0xc2f1d9))
                }, dp(8))
                isEnabled = false
                isFocusable = true
                setOnClickListener { chooseProfile() }
            }
            addView(profileButton, LinearLayout.LayoutParams(dp(48), dp(48)))
            if (!paused) addView(icon(
                if (filtering) "Adblock on" else "Adblock off",
                if (filtering) R.drawable.lucide_shield_check else R.drawable.lucide_shield_off
            ) { filterStatus() })
            addView(icon("Reload", R.drawable.lucide_rotate_cw) { browser?.reload() })
            addView(icon("End session", R.drawable.lucide_x) { finish() })
        }
        notice = label(15f).apply {
            setPadding(dp(16), dp(12), dp(16), dp(12))
            setTextColor(Color.BLACK)
            setBackgroundColor(Color.rgb(255, 229, 186))
            visibility = View.GONE
        }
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
        val close = drawable == R.drawable.lucide_x
        return ImageButton(this).apply {
            setImageResource(drawable)
            setColorFilter(if (close) tone("on_accent", 0xffffff) else ink)
            contentDescription = name
            isFocusable = true
            layoutParams = LinearLayout.LayoutParams(dp(48), dp(48))
            val circle = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(if (close) accent else Color.TRANSPARENT)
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
                    session == null && browser == null -> "Preparing Adblock…"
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
        val web = browser
        if (web != null && web.canGoBack()) web.goBack() else finish()
    }

    @Deprecated("For Android versions below 13")
    override fun onBackPressed() = previous()

    override fun onSaveInstanceState(state: Bundle) {
        adblockOverride?.let { state.putBoolean("ads", it) }
        state.putLong("start", start)
        state.putInt("profile", profile)
        state.putBoolean("isolated", isolated)
        state.putBoolean("desktop", browser?.settings?.useWideViewPort == true)
        if (::profiles.isInitialized && profiles.selected == profile) browser?.saveState(state)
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
            browser?.takeUnless { it.started }?.onPause()
            if (::cookies.isInitialized) BrowserRuntime.persist(cookies)
            clock.removeCallbacks(ticker)
            if (limit > 0 && !isFinishing) {
                clock.postDelayed(ticker, ((limit - elapsed()) * 1000).coerceAtLeast(0L))
            }
        }
        super.onPause()
    }

    override fun finish() {
        if (start > 0) {
            val result = Intent().putExtra("elapsed", elapsed())
            adblockOverride?.let { result.putExtra("ads", it) }
            setResult(RESULT_OK, result)
        }
        super.finish()
    }

    private fun disposeBrowser() {
        val web = browser ?: return
        browser = null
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
