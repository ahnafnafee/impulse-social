package org.impulse.social

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.util.AtomicFile
import android.util.Log
import android.webkit.WebResourceRequest
import androidx.javascriptengine.JavaScriptIsolate
import androidx.javascriptengine.JavaScriptSandbox
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import javax.net.ssl.HttpsURLConnection

/** The sandbox has no browser profile, DOM, Android bridge or network access.
 * Only background WebView and Reader workers wait for individual decisions. */
internal object UBlock {
    private val worker = Executors.newSingleThreadExecutor()
    private val downloads = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())
    private var sandbox: JavaScriptSandbox? = null
    private var engine: JavaScriptIsolate? = null
    private var initialized = false
    @Volatile var dirty = false
        private set
    @Volatile var updating = false
        private set

    private fun JavaScriptIsolate.eval(js: String) =
        evaluateJavaScriptAsync(js).get(45, TimeUnit.SECONDS)

    private fun lists(app: Context): List<JSONObject> {
        val json = JSONArray(app.assets.open("ublock/lists.json").bufferedReader().use { it.readText() })
        return List(json.length()) { json.getJSONObject(it) }
    }

    private fun cache(app: Context, path: String) =
        AtomicFile(File(app.filesDir, "ublock/" + path.substringAfterLast('/')))

    private fun load(app: Context, bundledOnly: Boolean = false): JavaScriptIsolate {
        val service = sandbox ?: JavaScriptSandbox.createConnectedInstanceAsync(app)
            .get(20, TimeUnit.SECONDS).also { sandbox = it }
        check(service.isFeatureSupported(JavaScriptSandbox.JS_FEATURE_EVALUATE_WITHOUT_TRANSACTION_LIMIT))
        val isolate = service.createIsolate()
        try {
            val code = app.assets.open("ublock/engine.js").bufferedReader().use { it.readText() }
            val domains = sites.flatMap { it.hosts }.distinct()
            isolate.eval(code + "\nubo.start(" + JSONArray(domains) + ")")
            for (list in lists(app)) {
                val path = list.getString("path")
                val cached = cache(app, path)
                val text = if (!bundledOnly && cached.baseFile.isFile) {
                    cached.openRead().bufferedReader().use { it.readText() }
                } else {
                    // Android's asset merger expands .gz sources when packaging.
                    app.assets.open("ublock/" + path.substringAfterLast('/')).bufferedReader().use { it.readText() }
                }
                // List text is data, never JavaScript source.
                isolate.eval("ubo.add(" + JSONObject.quote(text) + ")")
            }
            val count = isolate.eval("ubo.select()").toInt()
            check(count > 10000)
            if (BuildConfig.DEBUG) Log.i("ImpulseFilters", "uBlock ready: $count network filters")
            return isolate
        } catch (e: Exception) {
            isolate.close()
            throw e
        }
    }

    private fun initialize(app: Context) {
        if (initialized && !dirty) return
        initialized = true
        dirty = false
        if (!JavaScriptSandbox.isSupported()) return
        val next = try {
            load(app)
        } catch (e: Exception) {
            if (BuildConfig.DEBUG) Log.w("ImpulseFilters", "Sandbox initialization failed", e)
            if (engine != null || !File(app.filesDir, "ublock").exists()) return
            runCatching { load(app, true) }.getOrNull() ?: return
        }
        engine?.close()
        engine = next
    }

    fun warm(app: Context) {
        worker.execute { initialize(app) }
    }

    class Session(
        private val isolate: JavaScriptIsolate,
        val count: Int,
        val cosmeticScript: String
    ) {
        val blocked = AtomicInteger()
        private val decisions = RequestDecisions()
        @Volatile var origin = ""
        fun match(request: WebResourceRequest): Int {
            val uri = request.url
            if (uri.scheme != "https" && uri.scheme != "http") return 0
            val type = resourceType(request.requestHeaders, uri.path.orEmpty())
            return match(origin, uri.toString(), type)
        }

        fun match(page: String, url: String, type: String): Int {
            return try {
                val decision = decisions.resolve(page, url, type) {
                    val args = JSONArray(listOf(page, url, type))
                    isolate.evaluateJavaScriptAsync("ubo.match(...$args)").get(120, TimeUnit.MILLISECONDS).toInt()
                }
                if (decision == 1) blocked.incrementAndGet()
                decision
            } catch (_: Exception) {
                0 // Keep the built-in rules available if the renderer is busy.
            }
        }
    }

    fun prepare(app: Context, site: Site, custom: String, cosmetics: Boolean, ready: (Session?) -> Unit) {
        worker.execute {
            val session = try {
                initialize(app)
                engine?.let { isolate ->
                    val lines = custom.lineSequence().map(String::trim).filter(::isUboRule).joinToString("\n")
                    val count = isolate.eval("ubo.select(" + JSONObject.quote(lines) + ")").toInt()
                    val script = if (cosmetics) {
                        val data = isolate.eval("ubo.cosmetics(" + JSONArray(site.hosts) + ")")
                        val code = app.assets.open("ublock/cosmetics.js").bufferedReader().use { it.readText() }
                        "($code)($data);\n"
                    } else ""
                    Session(isolate, count, script)
                }
            } catch (e: Exception) {
                if (BuildConfig.DEBUG) Log.w("ImpulseFilters", "Filters unavailable", e)
                null
            }
            main.post { ready(session) }
        }
    }

    private val listeners = mutableListOf<(Int) -> Unit>()
    fun update(app: Context, force: Boolean, result: (Int) -> Unit) {
        listeners.add(result)
        if (updating) return
        updating = true
        downloads.execute {
            val prefs = app.getSharedPreferences("blocklists", Context.MODE_PRIVATE)
            val now = System.currentTimeMillis()
            var failures = 0
            for (item in lists(app)) {
                val path = item.getString("path")
                val interval = if (path.contains("quick-fixes")) 6L else 24L
                if (!force && now - prefs.getLong(path, 0) in 0 until TimeUnit.HOURS.toMillis(interval)) continue
                val file = cache(app, path)
                try {
                    val url = URL("https://ublockorigin.github.io/uAssetsCDN/$path")
                    val conn = url.openConnection() as HttpsURLConnection
                    try {
                        conn.instanceFollowRedirects = false
                        conn.connectTimeout = 8_000
                        conn.readTimeout = 15_000
                        BrowserFingerprint.applyTo(conn, BrowserFingerprint.currentProfile,
                            "text/plain,*/*;q=0.9", "https://ublockorigin.github.io/")
                        if (!force && file.baseFile.exists()) conn.ifModifiedSince = file.baseFile.lastModified()
                        if (conn.responseCode != 304) {
                            check(conn.responseCode == 200)
                            val bytes = conn.inputStream.use { input ->
                                val buf = ByteArray(32768)
                                val out = java.io.ByteArrayOutputStream()
                                while (true) {
                                    val n = input.read(buf)
                                    if (n < 0) break
                                    check(out.size() + n <= 6_000_000)
                                    out.write(buf, 0, n)
                                }
                                out.toByteArray()
                            }
                            val header = String(bytes, 0, minOf(1024, bytes.size), Charsets.UTF_8)
                            check(bytes.size > 1024 && header.contains("! Title: " + item.getString("title")))
                            val digest = MessageDigest.getInstance("SHA-256").digest(bytes)
                                .joinToString("") { "%02x".format(it) }
                            val current = if (file.baseFile.exists()) prefs.getString("hash:$path", "")
                                else item.getString("sha256")
                            if (digest != current) {
                                val stream = file.startWrite()
                                try {
                                    stream.write(bytes)
                                    file.finishWrite(stream)
                                } catch (e: Exception) {
                                    file.failWrite(stream)
                                    throw e
                                }
                                prefs.edit().putString("hash:$path", digest).apply()
                                dirty = true
                            }
                        }
                        prefs.edit().putLong(path, now).apply()
                    } finally {
                        conn.disconnect()
                    }
                } catch (_: Exception) {
                    failures++
                }
            }
            main.post {
                updating = false
                val callbacks = listeners.toList()
                listeners.clear()
                callbacks.forEach { it(failures) }
            }
        }
    }
}

// WebView can request the same avatar or media segment repeatedly as posts
// enter the viewport. Cache only successful decisions for this filter session.
internal class RequestDecisions(private val capacity: Int = 512) {
    private data class Key(val page: String, val url: String, val type: String)
    private val recent = object : LinkedHashMap<Key, Int>(64, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<Key, Int>) = size > capacity
    }

    fun resolve(page: String, url: String, type: String, evaluate: () -> Int): Int {
        if (page.length + url.length > 4096) return evaluate()
        val key = Key(page, url, type)
        synchronized(recent) { recent[key]?.let { return it } }
        // Never serialize unrelated network workers behind a sandbox call.
        val result = evaluate()
        synchronized(recent) { recent[key] = result }
        return result
    }
}

internal fun isUboRule(line: String) = line.startsWith("||") || line.startsWith("@@") ||
    line.startsWith("|http") || line.startsWith("/") || line.startsWith("*") ||
    line.contains("##") || line.contains("#@#") || line.contains("#?#")

internal fun resourceType(headers: Map<String, String>, path: String): String {
    val dest = headers.entries.firstOrNull { it.key.equals("Sec-Fetch-Dest", true) }?.value
    val accept = headers.entries.firstOrNull { it.key.equals("Accept", true) }?.value.orEmpty()
    return when (dest) {
        "script", "worker", "sharedworker" -> "script"
        "style" -> "stylesheet"
        "image", "font" -> dest
        "iframe", "frame" -> "sub_frame"
        "video", "audio" -> "media"
        "empty" -> "xmlhttprequest"
        else -> when (path.substringAfterLast('.', "").lowercase()) {
            "js", "mjs" -> "script"
            "css" -> "stylesheet"
            "woff", "woff2", "ttf", "otf" -> "font"
            "mp4", "webm", "mp3", "m4a" -> "media"
            "svg", "webp", "png", "gif", "jpg", "jpeg", "avif" -> "image"
            else -> when {
                accept.startsWith("image/") -> "image"
                accept.startsWith("text/css") -> "stylesheet"
                accept.startsWith("text/html") -> "sub_frame"
                "json" in accept || path.startsWith("/youtubei/") -> "xmlhttprequest"
                else -> "other"
            }
        }
    }
}
