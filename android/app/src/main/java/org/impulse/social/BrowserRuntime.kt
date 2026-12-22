package org.impulse.social

import android.content.Context
import android.graphics.Typeface
import android.webkit.CookieManager
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewStartUpConfig
import org.json.JSONObject
import java.util.concurrent.Executors
import java.util.concurrent.CompletableFuture

/** Share immutable assets and engine startup, never a WebView or a user's options. */
internal object BrowserRuntime {
    private val worker = Executors.newSingleThreadExecutor()
    private var started = false
    private val ready = CompletableFuture<Unit>()
    @Volatile private var cached: Assets? = null

    class Assets(private val context: Context) {
        private fun read(name: String) = context.assets.open(name).bufferedReader().use { it.readText() }
        val fingerprint = read("fingerprint.js")
        val source = read("filter.js")
        val reader by lazy { read("reader.js") }
        val readerPlayer by lazy { read("reader-player.js") }
        val darkReader by lazy { read("darkreader/darkreader.js") }
        val webContrast by lazy { read("web-contrast.css") }
        private val controls = JSONObject(read("controls.json"))
        val font: Typeface = Typeface.createFromAsset(context.assets, "GoogleSans.ttf")

        fun controlsFor(site: String) = JSONObject().put(site, controls.optJSONArray(site))
    }

    fun assets(context: Context) = cached ?: Assets(context.applicationContext).also { cached = it }

    // Called on the main thread once per process. Chromium schedules its own UI work.
    @WebViewCompat.ExperimentalAsyncStartUp
    private fun startEngine(context: Context) {
        WebViewCompat.startUpWebView(context, WebViewStartUpConfig.Builder(worker).build()) {
            ready.complete(Unit)
        }
    }

    fun whenReady(context: Context, action: Runnable) {
        warm(context.applicationContext)
        ready.thenRunAsync(action, androidx.core.content.ContextCompat.getMainExecutor(context))
    }

    @Suppress("UnsafeOptInUsageError")
    fun warm(context: Context) {
        if (started) return
        started = true
        worker.execute { assets(context) }
        startEngine(context)
        UBlock.warm(context)
    }

    // flush() can block on disk. Keep the profile manager alive until it completes,
    // without retaining the Activity or copying tokens into app preferences.
    fun persist(manager: CookieManager) {
        worker.execute { manager.flush() }
    }
}
