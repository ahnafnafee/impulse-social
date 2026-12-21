package org.impulse.social

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.os.Handler
import android.os.Looper
import android.util.LruCache
import android.view.View
import android.widget.ImageView
import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.lang.ref.WeakReference
import java.net.CookieHandler
import java.net.URI
import java.net.URL
import java.util.WeakHashMap
import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.FutureTask
import java.util.concurrent.RejectedExecutionException
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit
import javax.net.ssl.HttpsURLConnection

// The page supplies the image URL. Check it again here, independently of the DOM adapter.
internal fun readerImageUrl(site: String, value: String?): URL? {
    if (value == null || value.length !in 1..8192) return null
    val uri = runCatching { URI(value) }.getOrNull() ?: return null
    val host = uri.host?.lowercase() ?: return null
    if (uri.scheme != "https" || uri.rawAuthority != uri.host ||
        uri.rawFragment != null || uri.rawPath.length < 2) return null
    fun domain(base: String) = host == base || host.endsWith(".$base")
    val trusted = when (site) {
        "Reddit" -> host == "i.redd.it" || host == "preview.redd.it" || host == "external-preview.redd.it"
        "YouTube" -> host in youtubeHosts
        "Instagram", "Threads" -> domain("cdninstagram.com") || domain("fbcdn.net")
        "Facebook" -> domain("fbcdn.net")
        "Pinterest" -> domain("pinimg.com")
        "TikTok" -> domain("tiktokcdn.com") || domain("tiktokcdn-us.com") || domain("tiktokcdn-eu.com")
        "Tumblr" -> domain("media.tumblr.com")
        else -> false
    }
    return if (trusted) uri.toURL() else null
}

private val youtubeHosts = setOf("i.ytimg.com", "i1.ytimg.com", "i2.ytimg.com", "i3.ytimg.com", "i4.ytimg.com")
private const val MAX_BYTES = 4 * 1024 * 1024

internal fun readerImageBytes(input: InputStream): ByteArray? {
    val bytes = ByteArrayOutputStream()
    val chunk = ByteArray(16 * 1024)
    while (!Thread.currentThread().isInterrupted) {
        val n = input.read(chunk)
        if (n < 0) return bytes.toByteArray()
        if (n == 0 || bytes.size() + n > MAX_BYTES) return null
        bytes.write(chunk, 0, n)
    }
    return null
}

internal fun readerImageSample(width: Int, height: Int): Int? {
    if (width !in 1..16384 || height !in 1..16384 || width * height > 64_000_000) return null
    var sample = 1
    while (maxOf(width, height) > 1024 * sample) sample *= 2
    return sample
}

private fun downloadImage(url: URL): Bitmap? {
    // Never borrow the WebView profile or participate in a process-wide cookie jar.
    if (CookieHandler.getDefault() != null) return null
    val connection = url.openConnection() as HttpsURLConnection
    val bytes = try {
        connection.instanceFollowRedirects = false
        connection.useCaches = false
        connection.connectTimeout = 5_000
        connection.readTimeout = 5_000
        connection.setRequestProperty("Accept", "image/webp,image/jpeg,image/png,image/gif")
        if (connection.responseCode != 200 || connection.contentLengthLong > MAX_BYTES ||
            connection.contentType?.startsWith("image/", ignoreCase = true) != true) return null
        connection.inputStream.use { readerImageBytes(it) } ?: return null
    } finally {
        connection.disconnect()
    }
    if (Thread.currentThread().isInterrupted) return null
    val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
    options.inSampleSize = readerImageSample(options.outWidth, options.outHeight) ?: return null
    options.inJustDecodeBounds = false
    return BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
}

/** All view bindings and cached bitmaps belong to a single Reader snapshot. */
internal class ReaderMedia(private val site: Site, private val allowed: (String) -> Boolean) {
    private val main = Handler(Looper.getMainLooper())
    private val workers = ThreadPoolExecutor(2, 2, 15, TimeUnit.SECONDS, ArrayBlockingQueue(16))
        .apply { allowCoreThreadTimeOut(true) }
    private val grayscale = ColorMatrixColorFilter(ColorMatrix().apply { setSaturation(0f) })
    private val cache = object : LruCache<String, Bitmap>(12 * 1024 * 1024) {
        override fun sizeOf(key: String, value: Bitmap) = value.allocationByteCount
    }
    private class Binding(val url: String) {
        var task: FutureTask<Unit>? = null
        fun cancel() { task?.cancel(true) }
    }
    private val bindings = WeakHashMap<ImageView, Binding>()

    private fun display(view: ImageView, bitmap: Bitmap?) {
        view.setImageBitmap(bitmap)
        view.visibility = if (bitmap == null) View.GONE else View.VISIBLE
    }

    fun bind(view: ImageView, url: String?, gray: Boolean) {
        view.colorFilter = if (gray) grayscale else null
        val old = bindings[view]
        if (old != null && old.url == url) return
        bindings.remove(view)?.let {
            it.cancel()
            it.task?.let(workers::remove)
        }
        val target = readerImageUrl(site.name, url)
        if (url == null || target == null) {
            display(view, null)
            return
        }
        val binding = Binding(url)
        bindings[view] = binding
        cache.get(url)?.let { display(view, it); return }
        view.setImageDrawable(null)
        view.visibility = View.VISIBLE
        val row = WeakReference(view)
        val task = FutureTask<Unit> {
            val bitmap = try {
                if (row.get() != null && allowed(url) && binding.task?.isCancelled == false) {
                    downloadImage(target)
                } else null
            } catch (_: Exception) {
                null
            }
            main.post {
                val current = row.get() ?: return@post
                if (bindings[current] !== binding) return@post
                binding.task = null
                if (bitmap != null) cache.put(url, bitmap)
                display(current, bitmap)
            }
            Unit
        }
        binding.task = task
        try {
            workers.execute(task)
        } catch (_: RejectedExecutionException) {
            bindings.remove(view)
            display(view, null)
        }
    }

    fun clear() {
        for ((view, binding) in bindings) {
            binding.cancel()
            display(view, null)
        }
        bindings.clear()
        workers.queue.clear()
        cache.evictAll()
    }
}
