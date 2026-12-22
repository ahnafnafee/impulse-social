package org.impulse.social

import android.content.Context
import android.content.res.Resources
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.ImageDecoder
import android.graphics.drawable.Animatable
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.Drawable
import android.os.Build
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
import java.nio.ByteBuffer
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
        "Reddit" -> host == "i.redd.it" || host == "preview.redd.it" || host == "external-preview.redd.it" ||
            host in gifHosts && uri.rawPath.substringAfterLast('.').lowercase() in setOf("gif", "webp") ||
            redGifsPosters.matches(host) && uri.rawPath.substringAfterLast('.').lowercase() in posterTypes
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
private val gifHosts = setOf("media.tenor.com", "media.giphy.com", "media0.giphy.com", "media1.giphy.com",
    "media2.giphy.com", "media3.giphy.com", "media4.giphy.com")
private val redGifsPosters = Regex("thumbs[0-9]*[.]redgifs[.]com")
private val posterTypes = setOf("jpg", "jpeg", "png", "webp", "gif")
private const val MAX_BYTES = 4 * 1024 * 1024
private const val MAX_ANIMATION_BYTES = 12 * 1024 * 1024

internal fun readerImageBytes(input: InputStream, length: Long = -1, animated: Boolean = false): ByteArray? {
    val limit = if (animated) MAX_ANIMATION_BYTES else MAX_BYTES
    if (length > limit || length == 0L) return null
    // A declared length lets us decode a large GIF from one buffer without another full copy.
    if (length > 0) {
        val buffer = ByteArray(length.toInt())
        var offset = 0
        while (offset < buffer.size) {
            if (Thread.currentThread().isInterrupted) return null
            val n = input.read(buffer, offset, buffer.size - offset)
            if (n <= 0) return null
            offset += n
        }
        return buffer.takeIf { input.read() == -1 }
    }
    val bytes = ByteArrayOutputStream()
    val chunk = ByteArray(16 * 1024)
    while (!Thread.currentThread().isInterrupted) {
        val n = input.read(chunk)
        if (n < 0) return bytes.toByteArray()
        if (n == 0 || bytes.size() + n > limit) return null
        bytes.write(chunk, 0, n)
    }
    return null
}

internal fun readerImageSample(width: Int, height: Int, animated: Boolean = false): Int? {
    if (width !in 1..16384 || height !in 1..16384 || width * height > 64_000_000) return null
    // Animation decoders may retain multiple compositing buffers for a single visible row.
    if (animated && width * height > 4_194_304) return null
    val maxSide = if (animated) 768 else 1024
    var sample = 1
    while (maxOf(width, height) > maxSide * sample) sample *= 2
    return sample
}

private fun downloadImage(url: URL, referer: String): ByteArray? {
    // Never borrow the WebView profile or participate in a process-wide cookie jar.
    if (CookieHandler.getDefault() != null) return null
    val connection = url.openConnection() as HttpsURLConnection
    return try {
        connection.instanceFollowRedirects = false
        connection.useCaches = false
        connection.connectTimeout = 5_000
        connection.readTimeout = 5_000
        BrowserFingerprint.applyTo(connection, BrowserFingerprint.currentProfile,
            "image/gif,image/webp,image/jpeg,image/png", referer)
        if (connection.responseCode != 200) return null
        val mime = connection.contentType?.substringBefore(';')?.trim()?.lowercase() ?: return null
        if (!mime.startsWith("image/")) return null
        val motion = mime == "image/gif" || mime == "image/webp"
        connection.inputStream.use { readerImageBytes(it, connection.contentLengthLong, motion) }
    } finally {
        connection.disconnect()
    }
}

private fun decodeImage(resources: Resources, bytes: ByteArray): Drawable? {
    if (Thread.currentThread().isInterrupted) return null
    if (Build.VERSION.SDK_INT >= 28) {
        val source = ImageDecoder.createSource(ByteBuffer.wrap(bytes))
        return ImageDecoder.decodeDrawable(source) { decoder, info, _ ->
            require(info.isAnimated || bytes.size <= MAX_BYTES)
            val sample = requireNotNull(readerImageSample(info.size.width, info.size.height, info.isAnimated))
            decoder.setTargetSampleSize(sample)
        }
    }
    // Android 8 can show a still preview even without AnimatedImageDrawable.
    val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
    options.inSampleSize = readerImageSample(options.outWidth, options.outHeight, bytes.size > MAX_BYTES) ?: return null
    options.inJustDecodeBounds = false
    return BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)?.let { BitmapDrawable(resources, it) }
}

/** ListView temporarily detaches its scrap rows without a regular window detach. */
internal class ReaderImageView(context: Context) : ImageView(context) {
    private var requested = false
    var onExpand: (() -> Unit)? = null

    fun play(enabled: Boolean) {
        requested = enabled
        updatePlayback()
    }

    fun configurePlayback(autoplay: Boolean, interactive: Boolean) {
        val animation = drawable as? Animatable
        requested = autoplay && animation != null
        if (onExpand != null && drawable != null) {
            tooltipText = "View full screen"
            setOnClickListener { onExpand?.invoke() }
        } else if (interactive && animation != null) {
            tooltipText = "Play or pause animation"
            setOnClickListener {
                requested = !animation.isRunning
                updatePlayback()
            }
        } else {
            tooltipText = null
            setOnClickListener(null)
            isClickable = false
        }
        updatePlayback()
    }

    private fun updatePlayback(visible: Boolean = isShown && windowVisibility == VISIBLE) {
        val animation = drawable as? Animatable ?: return
        if (requested && visible && isAttachedToWindow && !isTemporarilyDetached) animation.start()
        else animation.stop()
    }

    override fun onVisibilityAggregated(isVisible: Boolean) {
        super.onVisibilityAggregated(isVisible)
        updatePlayback(isVisible)
    }

    override fun onStartTemporaryDetach() {
        super.onStartTemporaryDetach()
        updatePlayback(false)
    }

    override fun onFinishTemporaryDetach() {
        super.onFinishTemporaryDetach()
        updatePlayback()
    }

    override fun onDetachedFromWindow() {
        updatePlayback(false)
        super.onDetachedFromWindow()
    }
}

/** All view bindings and cached previews belong to a single Reader snapshot. */
internal class ReaderMedia(private val site: Site, private val allowed: (String) -> Boolean) {
    private val main = Handler(Looper.getMainLooper())
    private val workers = ThreadPoolExecutor(2, 2, 15, TimeUnit.SECONDS, ArrayBlockingQueue(16))
        .apply { allowCoreThreadTimeOut(true) }
    private val grayscale = ColorMatrixColorFilter(ColorMatrix().apply { setSaturation(0f) })
    // Each animated drawable owns its playback state and callback. Share only its encoded bytes.
    private sealed class Preview(val size: Int) {
        class Still(val bitmap: Bitmap) : Preview(bitmap.allocationByteCount)
        class Motion(val bytes: ByteArray) : Preview(bytes.size)
    }
    private val cache = object : LruCache<String, Preview>(12 * 1024 * 1024) {
        override fun sizeOf(key: String, value: Preview) = value.size
    }
    private class Binding(val url: String, val allowAnimation: Boolean, val interactive: Boolean, val poster: String?) {
        var task: FutureTask<Unit>? = null
        fun cancel() { task?.cancel(true) }
    }
    private val bindings = WeakHashMap<ImageView, Binding>()

    private fun display(view: ImageView, image: Drawable?, binding: Binding? = null) {
        (view.drawable as? Animatable)?.stop()
        view.setImageDrawable(image)
        (view as? ReaderImageView)?.configurePlayback(binding?.allowAnimation == true, binding?.interactive == true)
        view.visibility = if (image == null) View.GONE else View.VISIBLE
    }

    private fun load(
        target: URL, resources: Resources, binding: Binding, cached: Preview.Motion? = null
    ): Pair<Drawable, Preview>? {
        if (binding.task?.isCancelled != false) return null
        return try {
            if (cached == null && !allowed(target.toExternalForm())) return null
            if (binding.task?.isCancelled != false) return null
            val bytes = cached?.bytes ?: downloadImage(target, "https://${site.hosts.first()}/") ?: return null
            if (binding.task?.isCancelled != false) return null
            val drawable = decodeImage(resources, bytes) ?: return null
            val entry = when (drawable) {
                is BitmapDrawable -> Preview.Still(drawable.bitmap)
                is Animatable -> Preview.Motion(bytes)
                else -> return null
            }
            drawable to entry
        } catch (_: Exception) {
            null
        }
    }

    fun release(view: ImageView) {
        bindings.remove(view)?.let {
            it.cancel()
            it.task?.let(workers::remove)
        }
        (view as? ReaderImageView)?.onExpand = null
        display(view, null)
    }

    fun bind(
        view: ImageView, url: String?, gray: Boolean, allowAnimation: Boolean = true,
        interactive: Boolean = false, poster: String? = null, onReady: ((Boolean) -> Unit)? = null,
        onExpand: (() -> Unit)? = null
    ) {
        view.colorFilter = if (gray) grayscale else null
        val old = bindings[view]
        if (old != null && old.url == url && old.allowAnimation == allowAnimation &&
            old.interactive == interactive && old.poster == poster && view is ReaderImageView &&
            (view.onExpand == null) == (onExpand == null)) {
            view.onExpand = onExpand
            if (old.task == null) onReady?.invoke(view.drawable != null)
            return
        }
        release(view)
        val target = readerImageUrl(site.name, url)
        if (url == null || target == null) {
            onReady?.invoke(false)
            return
        }
        (view as? ReaderImageView)?.onExpand = onExpand
        val binding = Binding(url, allowAnimation, interactive, poster)
        bindings[view] = binding
        val resources = view.resources
        val cached = cache.get(url)
        if (cached is Preview.Still) {
            display(view, BitmapDrawable(resources, cached.bitmap))
            onReady?.invoke(true)
            return
        }
        view.visibility = View.VISIBLE
        val row = WeakReference(view)
        val task = FutureTask<Unit> {
            if (row.get() == null) return@FutureTask
            val result = load(target, resources, binding, cached as? Preview.Motion)
                ?: readerImageUrl(site.name, poster?.takeUnless { it == url })?.let {
                    load(it, resources, binding)
                }
            main.post {
                val current = row.get() ?: return@post
                if (bindings[current] !== binding) return@post
                binding.task = null
                if (result != null) cache.put(url, result.second)
                display(current, result?.first, binding)
                onReady?.invoke(result != null)
            }
            Unit
        }
        binding.task = task
        try {
            workers.execute(task)
        } catch (_: RejectedExecutionException) {
            bindings.remove(view)
            display(view, null)
            onReady?.invoke(false)
        }
    }

    fun clear() {
        for ((view, binding) in bindings) {
            binding.cancel()
            (view as? ReaderImageView)?.onExpand = null
            display(view, null)
        }
        bindings.clear()
        workers.queue.clear()
        cache.evictAll()
    }
}
