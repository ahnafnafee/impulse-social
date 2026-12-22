package org.impulse.social

import android.app.Activity
import android.app.Dialog
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.view.View
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.ImageButton
import android.widget.TextView
import androidx.media3.common.AudioAttributes
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.datasource.okhttp.OkHttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.ui.AspectRatioFrameLayout
import androidx.media3.ui.PlayerView
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import okhttp3.OkHttpClient
import org.json.JSONTokener
import java.io.ByteArrayInputStream
import java.io.IOException
import java.net.URI

private val streamTypes = setOf("mp4", "webm", "mpd", "m3u8")
private val redditHosts = setOf("v.redd.it", "i.redd.it", "preview.redd.it", "packaged-media.redd.it")
private val redGifsMedia = Regex("(?:thumbs[0-9]*|media[0-9]?)[.]redgifs[.]com")
private val redGifsEmbed = Regex("/ifr/[a-z0-9-]{1,128}")
private val embedAssets = setOf("www.redgifs.com", "api.redgifs.com", "assets.redgifs.com", "static.redgifs.com")

private fun https(value: String?): URI? {
    if (value == null || value.length !in 1..8192) return null
    val uri = runCatching { URI(value) }.getOrNull() ?: return null
    return uri.takeIf {
        it.scheme == "https" && it.host != null && it.rawAuthority == it.host &&
            it.rawFragment == null && it.rawPath.length > 1 && it.normalize() == it
    }
}

private fun videoHost(site: String, host: String): Boolean {
    fun domain(base: String) = host == base || host.endsWith(".$base")
    return when (site) {
        "Reddit" -> host in redditHosts || redGifsMedia.matches(host)
        "Instagram", "Threads" -> domain("cdninstagram.com") || domain("fbcdn.net")
        "Facebook" -> domain("fbcdn.net")
        "Pinterest" -> domain("pinimg.com")
        "TikTok" -> domain("tiktokcdn.com") || domain("tiktokcdn-us.com") || domain("tiktokcdn-eu.com")
        "Tumblr" -> domain("media.tumblr.com")
        else -> false
    }
}

// The adapter only reports media present on the page. Check its output again
// before it can create a network request. Never derive a stream from a post ID.
internal fun readerVideoUrl(site: String, value: String?): URI? {
    val uri = https(value) ?: return null
    if (!videoHost(site, uri.host)) return null
    val ext = uri.rawPath.substringAfterLast('.', "").lowercase()
    val gif = uri.host == "preview.redd.it" && ext == "gif" &&
        uri.rawQuery?.split('&')?.contains("format=mp4") == true
    return uri.takeIf { gif || ext in streamTypes }
}

internal fun readerEmbedUrl(site: String, value: String?): URI? = https(value)?.takeIf {
    site == "Reddit" && it.host == "www.redgifs.com" && it.rawQuery == null && redGifsEmbed.matches(it.rawPath)
}

internal fun readerEmbedAsset(value: String): Boolean {
    val host = https(value)?.host ?: return false
    return host in embedAssets || redGifsMedia.matches(host)
}

internal fun readerStreamAllowed(site: String, source: URI, next: String, allowed: (String) -> Boolean): Boolean {
    val url = https(next) ?: return false
    // Manifests may reference extensionless chunks or a separate audio track.
    // They cannot switch between Reddit's CDN and a third-party embed.
    return videoHost(site, url.host) && redGifsMedia.matches(source.host) == redGifsMedia.matches(url.host) &&
        allowed(next)
}

internal fun readerEmbedVideo(embed: URI, value: String?): URI? {
    val video = readerVideoUrl("Reddit", value) ?: return null
    if (!redGifsMedia.matches(video.host)) return null
    val id = embed.rawPath.substringAfterLast('/')
    val name = video.rawPath.substringAfterLast('/').substringBeforeLast('.').lowercase()
    return video.takeIf { name == id || name == "$id-mobile" || name == "$id-hd" || name == "$id-small" }
}

// Only Media3's byte range is forwarded. Neither WebView cookies nor a shared
// HTTP authenticator participate in native playback. Validate every hop before
// connecting, including requests opened by HLS and DASH parsers.
internal fun readerHttpClient(site: String, source: URI, allowed: (String) -> Boolean): OkHttpClient =
    OkHttpClient.Builder().followRedirects(false).followSslRedirects(false).addInterceptor { chain ->
        val original = chain.request()
        val request = okhttp3.Request.Builder()
        original.header("Range")?.let { request.header("Range", it) }
        request.header("Accept-Encoding", "identity")
        // Match the WebView's mobile form factor so CDN servers see one
        // browser, not a bare OkHttp client.
        request.header("User-Agent", BrowserFingerprint.mobileUserAgent(BrowserFingerprint.currentProfile))
        request.header("Accept", "*/*")
        request.header("Accept-Language", BrowserFingerprint.ACCEPT_LANGUAGE)
        request.header("Referer", "https://${source.host}/")
        request.header("Sec-Fetch-Dest", "video")
        request.header("Sec-Fetch-Mode", "no-cors")
        request.header("Sec-Fetch-Site", "cross-site")
        var url = original.url
        for (hop in 0..5) {
            if (!readerStreamAllowed(site, source, url.toString(), allowed)) throw IOException("Blocked media request")
            val response = chain.proceed(request.url(url).build())
            if (!response.isRedirect) return@addInterceptor response
            response.close()
            url = response.header("Location")?.let(url::resolve) ?: throw IOException("Missing media redirect")
        }
        throw IOException("Too many media redirects")
    }.build()

@Suppress("UnsafeOptInUsageError")
internal class ReaderVideo(
    private val activity: Activity,
    private val site: Site,
    private val allowed: (String) -> Boolean,
    private val onDismiss: () -> Unit = {},
) {
    private var current: Session? = null
    private fun dp(n: Int) = (activity.resources.displayMetrics.density * n + .5f).toInt()

    fun show(videoUrl: String?, embedUrl: String?, loop: Boolean = false, fallback: () -> Unit): Boolean {
        val source = readerVideoUrl(site.name, videoUrl)
        val embed = readerEmbedUrl(site.name, embedUrl)
        if (activity.isFinishing || activity.isDestroyed || current != null || source == null && embed == null) return false
        val session = Session(embed, loop, fallback)
        current = session
        session.open(source)
        return true
    }

    fun pause() {
        current?.pause()
    }

    fun release() {
        current?.close(notify = false)
    }

    private inner class Session(
        val embed: URI?,
        val loop: Boolean,
        val fallback: () -> Unit,
    ) {
        private val dialog = Dialog(activity, android.R.style.Theme_Material_NoActionBar)
        private val root = FrameLayout(dialog.context).apply {
            fitsSystemWindows = true
            setBackgroundColor(Color.BLACK)
        }
        private val content = FrameLayout(dialog.context)
        private val resize = TextView(dialog.context).apply {
            typeface = BrowserRuntime.assets(activity).font
            textSize = 15f
            setTextColor(Color.WHITE)
            setPadding(dp(16), 0, dp(16), 0)
            gravity = Gravity.CENTER
            isFocusable = true
            visibility = View.GONE
            background = pill()
        }
        private var player: ExoPlayer? = null
        private var surface: PlayerView? = null
        private var web: WebView? = null
        private var clearEmbed: (() -> Unit)? = null
        private var paused = false
        private var handedOff = false
        private val active get() = current === this && !activity.isFinishing && !activity.isDestroyed

        private fun pill() = GradientDrawable().apply {
            cornerRadius = dp(24).toFloat()
            setColor(0xb8272727.toInt())
        }

        fun open(source: URI?) {
            val close = ImageButton(dialog.context).apply {
                setImageResource(R.drawable.lucide_x)
                setColorFilter(Color.WHITE)
                background = pill()
                contentDescription = "Close video"
                setOnClickListener { close() }
            }
            root.addView(content, FrameLayout.LayoutParams(-1, -1))
            root.addView(close, FrameLayout.LayoutParams(dp(48), dp(48), Gravity.TOP or Gravity.START).apply {
                topMargin = dp(8)
                marginStart = dp(8)
            })
            root.addView(resize, FrameLayout.LayoutParams(-2, dp(48), Gravity.TOP or Gravity.END).apply {
                topMargin = dp(8)
                marginEnd = dp(8)
            })
            // System Back and the explicit close button share the same teardown.
            dialog.setOnDismissListener { close() }
            dialog.setContentView(root)
            dialog.show()
            if (source != null) play(source) else showEmbed()
        }

        fun pause() {
            paused = true
            if (web != null) close() else player?.pause()
        }

        fun close(notify: Boolean = true) {
            if (current !== this) return
            current = null
            dialog.setOnDismissListener(null)
            stopPlayer()
            web?.let { view ->
                web = null
                content.removeView(view)
                view.stopLoading()
                view.destroy()
            }
            clearEmbed?.invoke()
            clearEmbed = null
            dialog.dismiss()
            if (notify) onDismiss()
        }

        private fun fail() {
            if (!active) return
            close()
            fallback()
        }

        private fun stopPlayer() {
            surface?.let {
                it.player = null
                content.removeView(it)
            }
            surface = null
            resize.visibility = View.GONE
            player?.release()
            player = null
        }

        private fun play(source: URI) {
            if (!active || player != null) return
            val data = OkHttpDataSource.Factory(readerHttpClient(site.name, source, allowed))
            val exo = ExoPlayer.Builder(activity).setMediaSourceFactory(DefaultMediaSourceFactory(data)).build()
            player = exo
            val view = PlayerView(dialog.context).apply {
                player = exo
                setShowBuffering(PlayerView.SHOW_BUFFERING_WHEN_PLAYING)
                setShowNextButton(false)
                setShowPreviousButton(false)
                setShowSubtitleButton(true)
                setShowRewindButton(true)
                setShowFastForwardButton(true)
            }
            surface = view
            content.addView(view, FrameLayout.LayoutParams(-1, -1))
            resize.text = "Fill"
            resize.visibility = View.VISIBLE
            resize.setOnClickListener {
                val fill = view.resizeMode == AspectRatioFrameLayout.RESIZE_MODE_FIT
                view.resizeMode = if (fill) AspectRatioFrameLayout.RESIZE_MODE_ZOOM else AspectRatioFrameLayout.RESIZE_MODE_FIT
                resize.text = if (fill) "Fit" else "Fill"
            }
            exo.addListener(object : Player.Listener {
                override fun onIsPlayingChanged(isPlaying: Boolean) {
                    view.keepScreenOn = isPlaying
                    if (isPlaying) paused = false
                }
                override fun onPlayerError(error: PlaybackException) {
                    if (active && player === exo) {
                        stopPlayer()
                        when {
                            paused -> close()
                            web != null -> restoreEmbed()
                            embed != null -> showEmbed()
                            else -> fail()
                        }
                    }
                }
            })
            exo.setAudioAttributes(AudioAttributes.DEFAULT, true)
            exo.setHandleAudioBecomingNoisy(true)
            exo.repeatMode = if (loop) Player.REPEAT_MODE_ONE else Player.REPEAT_MODE_OFF
            exo.setMediaItem(MediaItem.fromUri(source.toString()))
            exo.prepare()
            exo.playWhenReady = !paused
        }

        // The official embed runs in its own profile only after a tap. It may
        // keep an opaque blob player, so native handoff is strictly optional.
        @Suppress("SetJavaScriptEnabled")
        private fun showEmbed() {
            val url = embed?.toString() ?: return fail()
            if (!WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) return fail()
            val view = WebView(activity)
            web = view
            WebViewCompat.setProfile(view, "ReaderRedGifs")
            val profile = WebViewCompat.getProfile(view)
            clearEmbed = {
                profile.cookieManager.removeAllCookies(null)
                profile.webStorage.deleteAllData()
            }
            profile.webStorage.deleteAllData()
            profile.cookieManager.setAcceptThirdPartyCookies(view, false)
            BrowserFingerprint.applyTo(view, desktop = false)
            view.settings.apply {
                cacheMode = WebSettings.LOAD_NO_CACHE
                allowFileAccess = false
                allowContentAccess = false
                mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                setSupportMultipleWindows(true)
            }
            view.setBackgroundColor(Color.BLACK)
            view.setDownloadListener { _, _, _, _, _ -> }
            view.webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true

                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                    val value = request.url.toString()
                    val valid = if (request.isForMainFrame) value == url else readerEmbedAsset(value)
                    if (valid && allowed(value)) return null
                    return WebResourceResponse("text/plain", "UTF-8", 403, "Blocked", emptyMap(),
                        ByteArrayInputStream(byteArrayOf()))
                }

                override fun onPageStarted(view: WebView, page: String, icon: android.graphics.Bitmap?) {
                    if (page != url) {
                        view.stopLoading()
                        fail()
                    }
                }

                override fun onPageFinished(view: WebView, page: String) {
                    if (page == url) probe(view, 0) else fail()
                }

                override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                    if (request.isForMainFrame) fail()
                }

                override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, error: WebResourceResponse) {
                    if (request.isForMainFrame) fail()
                }

                override fun onRenderProcessGone(view: WebView, detail: android.webkit.RenderProcessGoneDetail): Boolean {
                    fail()
                    return true
                }
            }
            content.addView(view, FrameLayout.LayoutParams(-1, -1))
            profile.cookieManager.removeAllCookies { if (active && web === view) view.loadUrl(url) }
        }

        private fun restoreEmbed() {
            // The web video was playing before handoff. Its original source
            // may still work when the independent native request cannot.
            val view = web ?: return fail()
            view.visibility = View.VISIBLE
            view.onResume()
            view.evaluateJavascript("""
                (() => {
                    const v = document.querySelector("video");
                    if (!v) return;
                    v.controls = true;
                    v.play().catch(() => {});
                })()
            """, null)
            android.widget.Toast.makeText(activity, "Using the web player", android.widget.Toast.LENGTH_SHORT).show()
        }

        private fun probe(view: WebView, attempt: Int) {
            if (!active || handedOff || web !== view || view.url != embed.toString() || player != null) return
            view.evaluateJavascript("""
                (() => {
                    const v = document.querySelector("video");
                    if (!v || !v.getClientRects().length || v.paused || v.ended) return null;
                    return v.currentSrc.length <= 8192 ? v.currentSrc : null;
                })()
            """) { raw ->
                if (!active || handedOff || web !== view || player != null) return@evaluateJavascript
                val value = runCatching { JSONTokener(raw).nextValue() as? String }.getOrNull()
                val source = readerEmbedVideo(embed ?: return@evaluateJavascript, value)
                if (source != null) {
                    handedOff = true
                    view.evaluateJavascript("document.querySelector('video')?.pause()", null)
                    view.visibility = View.INVISIBLE
                    view.onPause()
                    play(source)
                } else if (attempt < 7) view.postDelayed({ probe(view, attempt + 1) }, 750L)
            }
        }
    }
}
