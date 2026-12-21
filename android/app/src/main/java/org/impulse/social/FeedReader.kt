package org.impulse.social

import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.text.TextUtils
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import android.widget.*
import org.json.JSONObject
import java.net.URI

/** The document is untrusted. Revalidate links before they reach WebView.loadUrl. */
internal fun Site.readerLink(page: String, target: String): Boolean {
    if (target.length > 600 || !accepts(page) || !accepts(target)) return false
    val uri = URI(target)
    if (uri.host != URI(page).host || uri.rawFragment != null || uri.normalize() != uri ||
        uri.rawQuery != null && name != "YouTube" && !(name == "Facebook" && uri.rawPath == "/permalink.php")) return false
    val path = uri.rawPath
    return when (name) {
        "YouTube" -> path == "/watch" && uri.rawQuery?.matches(Regex("v=[a-zA-Z0-9_-]+")) == true
        "Reddit" -> path.matches(Regex("/(?:r/[\\w+]+/)?comments/\\w+(?:/.*)?"))
        "Instagram" -> path.matches(Regex("/(?:[\\w.]+/)?(?:p|reel)/[\\w-]+/?"))
        "Facebook" -> path.matches(Regex("/(?:[\\w.]+/posts/[\\w-]+|groups/[^/]+/posts/\\d+)/?")) ||
            (path == "/permalink.php" && uri.rawQuery?.matches(Regex("story_fbid=[\\w-]+&id=\\d+")) == true)
        "Pinterest" -> path.matches(Regex("/pin/[\\w-]+/?"))
        "Threads" -> path.matches(Regex("/@[\\w.]+/post/[\\w-]+/?"))
        "TikTok" -> path.matches(Regex("/@[\\w.]+/video/\\d+/?"))
        "Tumblr" -> path.matches(Regex("/(?:[\\w-]+/\\d+|blog/view/[\\w-]+/\\d+)(?:/[^/]*)?"))
        else -> false
    }
}

/** A single in-memory snapshot of the current profile's filtered feed. */
internal class FeedReader(
    private val web: WebView,
    private val container: FrameLayout,
    private val site: Site,
    private val colors: JSONObject,
    private val hideHome: Boolean,
    private val hideShorts: Boolean,
    private val website: () -> Unit,
) {
    private data class Post(val url: String, val author: String, val title: String,
                            val summary: String, val duration: String)
    private val context = web.context
    private val font = BrowserRuntime.assets(context).font
    private val script = BrowserRuntime.assets(context).reader
    private fun dp(n: Int) = (n * context.resources.displayMetrics.density + .5f).toInt()
    private fun color(key: String, fallback: Int) = colors.optInt(key, fallback) or Color.BLACK
    private val ink = color("ink", 0x123930)
    private val accent = color("accent", 0x006b50)
    private val secondary = color("secondary", 0x406056)
    private val soft = color("soft", 0xe3efe7)
    private fun label(size: Float, weight: Int, tint: Int) = TextView(context).apply {
        typeface = font
        fontVariationSettings = "'wght' $weight"
        textSize = size
        setTextColor(tint)
        includeFontPadding = false
        setLineSpacing(dp(2).toFloat(), 1f)
    }
    private fun shape(tint: Int, radius: Int) = GradientDrawable().apply {
        cornerRadius = dp(radius).toFloat()
        setColor(tint)
    }
    private fun button(name: String) = label(15f, 600, accent).apply {
        text = name
        gravity = Gravity.CENTER
        minHeight = dp(48)
        isFocusable = true
        setPadding(dp(16), dp(8), dp(16), dp(8))
        background = RippleDrawable(ColorStateList.valueOf(0x22777777), shape(soft, 24), null)
    }

    private val posts = ArrayList<Post>()
    private val adapter = object : BaseAdapter() {
        override fun getCount() = posts.size
        override fun getItem(position: Int) = posts[position]
        override fun getItemId(position: Int) = position.toLong()
        override fun getView(position: Int, recycled: View?, parent: ViewGroup) =
            (recycled as? Row ?: Row()).apply { bind(posts[position]) }
    }
    private inner class Row : LinearLayout(web.context) {
        private val author = label(14f, 600, accent).apply {
            setSingleLine()
            ellipsize = TextUtils.TruncateAt.END
        }
        private val duration = label(13f, 550, secondary).apply {
            setPadding(dp(8), dp(3), dp(8), dp(3))
            background = shape(soft, 10)
        }
        private val title = label(19f, 650, ink).apply { setPadding(0, dp(6), 0, 0) }
        private val summary = label(15f, 400, secondary).apply {
            setPadding(0, dp(6), 0, 0)
            maxLines = 3
            ellipsize = TextUtils.TruncateAt.END
        }
        init {
            orientation = VERTICAL
            background = RippleDrawable(ColorStateList.valueOf(0x22777777),
                shape(color("surface", 0xffffff), 18), null)
            setPadding(dp(18), dp(15), dp(18), dp(17))
            addView(LinearLayout(context).apply {
                gravity = Gravity.CENTER_VERTICAL
                addView(author, LayoutParams(0, -2, 1f))
                addView(duration)
            }, LayoutParams(-1, -2))
            addView(title)
            addView(summary)
        }
        fun bind(post: Post) {
            author.text = post.author
            title.text = post.title
            summary.text = post.summary
            summary.visibility = if (post.summary.isEmpty()) GONE else VISIBLE
            duration.text = post.duration
            duration.visibility = if (post.duration.isEmpty()) GONE else VISIBLE
        }
    }

    private val more = button("Load more").apply { setOnClickListener { scan(0, true) } }
    private val list = ListView(context).apply {
        divider = android.graphics.drawable.ColorDrawable(Color.TRANSPARENT)
        dividerHeight = dp(6)
        addFooterView(more, null, false)
        adapter = this@FeedReader.adapter
        setOnItemClickListener { _, _, index, _ ->
            val post = posts.getOrNull(index) ?: return@setOnItemClickListener
            if (page != web.url || !site.readerLink(page, post.url)) return@setOnItemClickListener
            returnPage = page
            position = firstVisiblePosition
            offset = getChildAt(0)?.top ?: 0
            hide()
            web.loadUrl(post.url)
        }
    }
    private val view = LinearLayout(context).apply {
        orientation = LinearLayout.VERTICAL
        setBackgroundColor(color("background", 0xf4f8f5))
        setPadding(dp(14), 0, dp(14), dp(8))
        addView(LinearLayout(context).apply {
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(4), dp(10), 0, dp(10))
            addView(label(23f, 650, ink).apply { text = "Reader" }, LinearLayout.LayoutParams(0, -2, 1f))
            addView(button("Website").apply { setOnClickListener { website() } })
        }, LinearLayout.LayoutParams(-1, -2))
        addView(list, LinearLayout.LayoutParams(-1, 0, 1f))
    }

    private var returnPage: String? = null
    private var position = 0
    private var offset = 0
    private var page = ""
    private var generation = 0
    private var pending: Runnable? = null
    private var busy = false
    private val originalAccessibility = web.importantForAccessibility

    fun hide() {
        generation++
        pending?.let(web::removeCallbacks)
        pending = null
        busy = false
        page = ""
        container.removeView(view)
        web.importantForAccessibility = originalAccessibility
        posts.clear()
        adapter.notifyDataSetChanged()
    }

    fun navigate(url: String, manual: Boolean = false) {
        if (url == page && !manual) return
        hide()
        if (!site.accepts(url)) return
        page = url
        schedule(if (manual) 0L else 450L) { scan(0, false, manual) }
    }

    private fun schedule(delay: Long, run: () -> Unit) {
        pending = Runnable(run).also { web.postDelayed(it, delay) }
    }

    private fun scan(attempt: Int, append: Boolean, manual: Boolean = false) {
        if (busy || page != web.url || !web.isAttachedToWindow) return
        busy = true
        more.isEnabled = false
        more.text = "Loading…"
        val token = generation
        val code = "($script)(\"${site.name}\",${append && attempt == 0},$hideHome,$hideShorts)"
        web.evaluateJavascript(code) { raw ->
            if (generation != token) return@evaluateJavascript
            busy = false
            if (page != web.url) return@evaluateJavascript hide()
            val data = runCatching { JSONObject(raw) }.getOrNull()
            val items = data?.optJSONArray("items")
            val before = posts.size
            // YouTube often paints the first two results ahead of the rest.
            // Recheck once before committing a very short first page.
            if (!append && attempt == 0 && items != null && items.length() in 1..3) {
                schedule(800L) { scan(1, false, manual) }
                return@evaluateJavascript
            }
            val seen = posts.mapTo(HashSet()) { it.url }
            if (items != null && data.optString("page") == page) {
                for (i in 0 until minOf(items.length(), 60)) {
                    val item = items.optJSONObject(i) ?: continue
                    val url = item.optString("url")
                    val title = item.optString("title").take(320)
                    if (title.isBlank() || !seen.add(url) || !site.readerLink(page, url)) continue
                    posts.add(Post(url, item.optString("author").take(70), title,
                        item.optString("summary").take(280), item.optString("duration").take(12)))
                    if (posts.size >= 300) break
                }
            }
            if (items != null && before == posts.size && attempt < 3) {
                schedule(650L * (attempt + 1)) { scan(attempt + 1, append, manual) }
                return@evaluateJavascript
            }
            more.isEnabled = posts.size < 300
            more.text = when {
                posts.size >= 300 -> "Open Website to continue"
                before == posts.size -> "Check for more posts"
                else -> "Load more"
            }
            if (posts.isEmpty()) {
                if (manual) Toast.makeText(context, "Reader opens on supported feeds. Showing the website.",
                    Toast.LENGTH_SHORT).show()
                return@evaluateJavascript
            }
            adapter.notifyDataSetChanged()
            if (view.parent == null) {
                web.importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
                container.addView(view, FrameLayout.LayoutParams(-1, -1))
                if (returnPage == page) list.setSelectionFromTop(position.coerceAtMost(posts.lastIndex), offset)
                else list.setSelection(0)
                returnPage = null
            }
        }
    }
}
