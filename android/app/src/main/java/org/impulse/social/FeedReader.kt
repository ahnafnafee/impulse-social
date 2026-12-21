package org.impulse.social

import android.app.Activity
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.text.Editable
import android.text.InputFilter
import android.text.InputType
import android.text.TextUtils
import android.text.TextWatcher
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.webkit.WebView
import android.widget.*
import org.json.JSONObject
import java.net.URI
import java.net.URLDecoder
import java.net.URLEncoder

private val postRoutes = mapOf(
    "YouTube" to Regex("/(?:watch\\?v=[\\w-]+|shorts/[\\w-]+/?)"),
    "Reddit" to Regex("/(?:(?:r/[\\w+]+|(?:u|user)/[\\w-]+)/)?comments/\\w+(?:/.*)?"),
    "Instagram" to Regex("/(?:[\\w.]+/)?(?:p|reels?)/[\\w-]+/?"),
    "Facebook" to Regex("/(?:" +
        "(?:story|permalink)\\.php\\?story_fbid=[\\w-]+(?:&id=\\d+)?" +
        "|photo(?:\\.php|/?)\\?fbid=[\\w-]+" +
        "|(?:watch/?|video\\.php)\\?v=\\d+" +
        "|(?:posts/[\\w-]+|reels?/\\d+|(?:[\\w.-]+/)?videos/\\d+|groups/[\\w.-]+/(?:posts|permalink)/[\\w-]+" +
        "|[\\w.-]+/(?:posts/[\\w-]+|photos/(?:[\\w.-]+/)?\\d+))/?)"),
    "Pinterest" to Regex("/pin/[\\w-]+/?"),
    "Threads" to Regex("/@[\\w.]+/post/[\\w-]+/?"),
    "TikTok" to Regex("/@[\\w.]+/(?:video|photo)/\\d+/?"),
    "Tumblr" to Regex("/(?:[\\w-]+/\\d+|blog/view/[\\w-]+/\\d+)(?:/[^/?]*)?"),
)
private val reelPath = Regex("^/(?:[\\w.]+/)?reels?/")
private val clipPath = Regex("^/@[\\w.]+/video/")

internal fun Site.readerShortRoute(path: String) = when (name) {
    "YouTube" -> path.startsWith("/shorts/")
    "Instagram", "Facebook" -> reelPath.containsMatchIn(path)
    "TikTok" -> clipPath.containsMatchIn(path)
    else -> false
}

private fun Site.readerOrigin(uri: URI): Boolean {
    val domain = when (uri.host.substringBefore('.')) {
        "m", "www", "old" -> uri.host.substringAfter('.')
        else -> uri.host
    }
    return domain == name.lowercase() + ".com" || (name == "Threads" && domain == "threads.net")
}

/** The document is untrusted. Revalidate links before they reach WebView.loadUrl. */
internal fun Site.readerLink(page: String, target: String): Boolean {
    if (target.length > 600 || !accepts(page) || !accepts(target)) return false
    val uri = URI(target)
    if (uri.host != URI(page).host || !readerOrigin(uri) || uri.rawFragment != null || uri.normalize() != uri) return false
    if (uri.rawQuery != null && name != "YouTube" && name != "Facebook") return false
    return postRoutes[name]?.matches(uri.rawPath + (uri.rawQuery?.let { "?$it" } ?: "")) == true
}

// A redirect can change the origin, slug or tracking parameters. The adapter
// checks this candidate against the original post ID before extracting it.
internal fun Site.readerDetailPage(page: String): Boolean {
    if (!accepts(page)) return false
    val uri = URI(page)
    if (!readerOrigin(uri) || uri.normalize() != uri) return false
    if (postRoutes[name]?.matches(uri.rawPath) == true) return true
    return when (name) {
        "YouTube" -> uri.rawPath == "/watch" && uri.rawQuery != null
        "Facebook" -> uri.rawQuery != null && (uri.rawPath in setOf("/story.php", "/permalink.php", "/photo",
            "/photo.php", "/photo/", "/watch", "/watch/", "/video.php") ||
            uri.rawPath.matches(Regex("/groups/[\\w.-]+/?")) &&
            uri.rawQuery.split('&').any { it.matches(Regex("multi_permalinks=[\\w-]+")) })
        else -> false
    }
}

// YouTube updates the timestamp, playlist and other history parameters while
// the same document is playing. A new document always goes through hide().
internal fun Site.sameReaderWatch(page: String, next: String): Boolean {
    if (name != "YouTube" || !readerDetailPage(page) || !readerDetailPage(next)) return false
    val before = URI(page)
    val after = URI(next)
    if (before.host != after.host || before.rawPath != "/watch" || after.rawPath != "/watch") return false
    fun id(uri: URI) = uri.rawQuery.split('&').singleOrNull { it.startsWith("v=") }
        ?.substringAfter('=')?.takeIf { it.matches(Regex("[\\w-]+")) }
    return id(before)?.let { it == id(after) } == true
}

private const val SEARCH_LIMIT = 250
private val searchFeeds = mapOf(
    "Reddit" to Regex("/(?:r/[\\w+]+/?)?(?:(?:hot|new|rising|top|best|controversial|search)/?)?"),
    "YouTube" to Regex("/(?:results|feed/(?:subscriptions|trending|history|explore)|playlist|@[\\w.-]+/(?:videos|streams))?/?"),
)

/** Search only from public Reader routes and keep the query on the current profile's origin. */
private fun Site.searchSource(page: String): URI? {
    val feeds = searchFeeds[name] ?: return null
    if (!accepts(page)) return null
    val uri = URI(page)
    if (!readerOrigin(uri) || uri.normalize() != uri) return null
    return uri.takeIf { feeds.matches(it.rawPath) || readerDetailPage(page) }
}

internal fun Site.readerSearchUrl(page: String, text: String): String? {
    val source = searchSource(page) ?: return null
    val query = text.trim()
    if (query.isEmpty() || query.length > SEARCH_LIMIT || query.any(Char::isISOControl)) return null
    val path = if (name == "Reddit") "/search/?q=" else "/results?search_query="
    return "https://" + source.host + path + URLEncoder.encode(query, "UTF-8")
}

internal fun Site.readerSearchQuery(page: String): String? {
    val source = searchSource(page) ?: return null
    val field = when {
        name == "Reddit" && source.rawPath.matches(Regex("/(?:r/[\\w+]+/)?search/?")) -> "q="
        name == "YouTube" && source.rawPath.trimEnd('/') == "/results" -> "search_query="
        else -> return null
    }
    val raw = source.rawQuery?.split('&')?.firstOrNull { it.startsWith(field) } ?: return null
    return runCatching { URLDecoder.decode(raw.substringAfter('='), "UTF-8") }.getOrNull()
        ?.trim()?.takeIf { it.length in 1..SEARCH_LIMIT && it.none(Char::isISOControl) }
}

internal enum class ReaderPlayback { TEXT, PLAYER, MEDIA, WAIT, WEBSITE }

/** The feed can know a video is coming before the permalink has mounted its player. */
internal fun readerPlayback(
    feedVideo: Boolean, postVideo: Boolean, gif: Boolean, player: Boolean, hidden: Boolean, attempt: Int,
    direct: Boolean = false,
): ReaderPlayback = when {
    hidden -> ReaderPlayback.TEXT
    direct -> ReaderPlayback.MEDIA
    player -> ReaderPlayback.PLAYER
    !postVideo && (!feedVideo || gif) -> ReaderPlayback.TEXT
    attempt < 3 -> ReaderPlayback.WAIT
    else -> ReaderPlayback.WEBSITE
}

internal fun readerSlides(site: String, urls: List<String>, hidden: Boolean): List<String> {
    if (hidden) return emptyList()
    return urls.take(20).filter { readerImageUrl(site, it) != null }.distinct()
}

internal fun Site.readerVideoNotice(hideShorts: Boolean, hideVideo: Boolean): String = when {
    hideVideo -> "Videos hidden"
    !hideShorts -> ""
    name == "Pinterest" -> "Video pins hidden"
    name == "TikTok" -> "Video clips hidden"
    name in setOf("Reddit", "Threads", "Tumblr") -> "Video posts hidden"
    else -> ""
}

/** A single in-memory snapshot of the current profile's filtered feed. */
internal class FeedReader(
    activity: Activity,
    private val web: WebView,
    private val container: FrameLayout,
    private val site: Site,
    private val colors: JSONObject,
    private val hideHome: Boolean,
    private val hideShorts: Boolean,
    private val options: JSONObject,
    private val media: ReaderMedia,
    allowed: (String, String) -> Boolean,
    private val website: () -> Unit,
) {
    private sealed interface Entry
    private data class Post(
        val url: String, val author: String, val title: String, val summary: String,
        val duration: String, val meta: String, val video: Boolean, val gif: Boolean,
        val images: List<String>, val poster: String?, val videoUrl: String?, val embedUrl: String?,
    ) : Entry {
        val thumbnail get() = images.firstOrNull() ?: poster
        val direct get() = videoUrl != null || embedUrl != null
    }
    private data class Photo(val post: Post, val index: Int) : Entry
    private data class Comment(val author: String, val body: String, val meta: String, val depth: Int) : Entry
    private val compact = options.optBoolean("compact")
    private val gray = options.optBoolean("gray")
    private val hideComments = options.optBoolean("hideComments")
    private val hideVideo = options.optBoolean("hideVideo")
    private val hideImages = options.optBoolean("hideImages")
    private val allowAnimation = options.optBoolean("allowAnimation", true)
    private val context = web.context
    private val font = BrowserRuntime.assets(context).font
    private val script = BrowserRuntime.assets(context).reader
    private fun dp(n: Int) = (n * context.resources.displayMetrics.density + .5f).toInt()
    private fun color(key: String, fallback: Int) = colors.optInt(key, fallback) or Color.BLACK
    private val ink = color("ink", 0x123930)
    private val accent = color("accent", 0x006b50)
    private val secondary = color("secondary", 0x406056)
    private val soft = color("soft", 0xe3efe7)
    private val gallery = ReaderGallery(activity, media, gray, allowAnimation) { restorePlayer() }
    private val video = ReaderVideo(activity, site, { url ->
        val type = when {
            readerEmbedUrl(site.name, url) != null -> "sub_frame"
            readerVideoUrl(site.name, url) != null -> "media"
            else -> resourceType(emptyMap(), android.net.Uri.parse(url).path.orEmpty())
        }
        allowed(url, type)
    }) { restorePlayer() }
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

    private fun TextView.show(value: String) {
        text = value
        visibility = if (value.isBlank()) View.GONE else View.VISIBLE
    }

    private val rows = ArrayList<Entry>()
    private var sideThumbnails = false
    private val adapter = object : BaseAdapter() {
        override fun getCount() = rows.size
        override fun getItem(position: Int) = rows[position]
        override fun getItemId(position: Int) = position.toLong()
        override fun areAllItemsEnabled() = false
        override fun isEnabled(position: Int) = rows.getOrNull(position) !is Comment
        override fun getViewTypeCount() = 4
        override fun getItemViewType(position: Int) = when (rows[position]) {
            is Post -> if (sideThumbnails) 3 else 0
            is Photo -> 1
            is Comment -> 2
        }
        override fun getView(position: Int, recycled: View?, parent: ViewGroup): View =
            when (val row = rows[position]) {
                is Post -> (recycled as? PostRow ?: PostRow()).apply { bind(row) }
                is Photo -> (recycled as? ImageView ?: photo()).apply {
                    contentDescription = "Open image ${row.index + 1} of ${row.post.images.size}"
                    media.bind(this, row.post.images[row.index], gray, allowAnimation, interactive = true,
                        poster = row.post.poster.takeIf { row.index == 0 }) { openImages(row.post, row.index) }
                }
                is Comment -> (recycled as? CommentRow ?: CommentRow()).apply { bind(row) }
            }
    }

    private fun photo() = ReaderImageView(context).apply {
        adjustViewBounds = true
        scaleType = ImageView.ScaleType.FIT_CENTER
        maxHeight = dp(620)
        background = shape(soft, 14)
        clipToOutline = true
    }

    private inner class PostRow : LinearLayout(web.context) {
        private val author = label(14f, 600, accent).apply {
            setSingleLine()
            ellipsize = TextUtils.TruncateAt.END
        }
        private val badge = label(14f, 600, accent).apply {
            setSingleLine()
            maxEms = 10
            ellipsize = TextUtils.TruncateAt.END
            gravity = Gravity.CENTER
            minHeight = dp(48)
            compoundDrawablePadding = dp(6)
            setPadding(dp(12), 0, dp(12), 0)
            background = RippleDrawable(ColorStateList.valueOf(0x22777777), shape(soft, 24), null)
        }
        private val title = label(19f, 650, ink).apply { setPadding(0, dp(6), 0, 0) }
        private val summary = label(16f, 400, ink).apply {
            setPadding(0, dp(6), 0, 0)
            setLineSpacing(dp(4).toFloat(), 1f)
        }
        private val thumbnail = photo().apply {
            scaleType = ImageView.ScaleType.CENTER_CROP
            importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_YES
        }
        private val meta = label(13f, 500, secondary).apply { setPadding(0, dp(9), 0, 0) }
        init {
            orientation = VERTICAL
            background = RippleDrawable(ColorStateList.valueOf(0x22777777),
                shape(color("surface", 0xffffff), 18), null)
            val inset = dp(if (compact) 12 else 16)
            setPadding(inset, inset, inset, inset)
            addView(LinearLayout(context).apply {
                gravity = Gravity.CENTER_VERTICAL
                addView(author, LayoutParams(0, -2, 1f))
                addView(badge)
            }, LayoutParams(-1, -2))
            if (sideThumbnails) {
                // Reddit search often provides only a tiny preview. Use a separate
                // recycled layout so opening the post can still show full media.
                addView(LinearLayout(context).apply {
                    addView(LinearLayout(context).apply {
                        orientation = VERTICAL
                        addView(title)
                        addView(summary)
                    }, LayoutParams(0, -2, 1f))
                    addView(thumbnail, LayoutParams(dp(64), dp(64)).apply {
                        marginStart = dp(12)
                        topMargin = dp(6)
                    })
                }, LayoutParams(-1, -2))
            } else {
                addView(title)
                addView(summary)
                addView(thumbnail, LayoutParams(-1, dp(if (compact) 100 else 192)).apply { topMargin = dp(12) })
            }
            addView(meta)
        }
        fun bind(post: Post) {
            author.text = post.author
            title.text = post.title
            title.textSize = if (detail) 22f else if (compact) 17f else 19f
            title.maxLines = if (detail) Int.MAX_VALUE else 4
            title.ellipsize = if (detail) null else TextUtils.TruncateAt.END
            summary.maxLines = if (detail) Int.MAX_VALUE else if (compact) 1 else 3
            summary.ellipsize = if (detail) null else TextUtils.TruncateAt.END
            summary.setTextColor(if (detail) ink else secondary)
            summary.show(post.summary)
            // The card still opens the post. The media controls have their own tap targets.
            setOnClickListener { openPost(post) }
            isClickable = !detail
            val playing = detail && player
            val action = when {
                playing -> "Expand"
                post.video && post.gif -> "Play GIF"
                post.video -> post.duration.ifBlank { "Play" }
                post.images.size > 1 -> "${post.images.size} photos"
                post.gif && post.images.isNotEmpty() -> "GIF"
                else -> ""
            }
            badge.show(action)
            if (action.isNotEmpty()) {
                val icon = when {
                    playing -> R.drawable.lucide_maximize
                    post.video -> R.drawable.lucide_play
                    else -> R.drawable.lucide_layers
                }
                val glyph = context.getDrawable(icon)!!.mutate().apply {
                    setTint(accent)
                    setBounds(0, 0, dp(18), dp(18))
                }
                badge.setCompoundDrawablesRelative(glyph, null, null, null)
                badge.contentDescription = when {
                    playing -> "Expand video"
                    post.video -> "Play video"
                    else -> "Open $action"
                }
                badge.setOnClickListener { openMedia(post) }
            }
            meta.show(post.meta)
            val preview = post.thumbnail.takeIf { !detail || post.video && !player }
            thumbnail.contentDescription = if (post.video) "Play video" else "Open image"
            media.bind(thumbnail, preview, gray, allowAnimation, interactive = true,
                poster = post.poster) { openMedia(post) }
        }
    }

    private inner class CommentRow : LinearLayout(web.context) {
        private val author = label(14f, 600, accent)
        private val body = label(16f, 400, ink).apply { setPadding(0, dp(4), 0, 0) }
        private val meta = label(13f, 500, secondary).apply { setPadding(0, dp(6), 0, 0) }
        init {
            orientation = VERTICAL
            background = shape(color("surface", 0xffffff), 14)
            addView(author)
            addView(body)
            addView(meta)
        }
        fun bind(comment: Comment) {
            setPaddingRelative(dp(16 + comment.depth * 14), dp(12), dp(16), dp(12))
            author.show(comment.author)
            body.text = comment.body
            meta.show(comment.meta)
        }
    }

    private var detail = false
    private var player = false
    private var expanded = false
    private var inPip = false
    private val heading = label(23f, 650, ink).apply {
        setSingleLine()
        ellipsize = TextUtils.TruncateAt.END
    }
    private val notice = label(13f, 500, secondary)
    private val more = button("Load more").apply { setOnClickListener { scan(0, true) } }
    private val list = ListView(context).apply {
        divider = android.graphics.drawable.ColorDrawable(Color.TRANSPARENT)
        dividerHeight = dp(6)
        addFooterView(more, null, false)
        adapter = this@FeedReader.adapter
        setOnItemClickListener { _, _, index, _ ->
            val post = rows.getOrNull(index) as? Post ?: return@setOnItemClickListener
            openPost(post)
        }
    }

    private fun openPost(post: Post, expand: Boolean = false) {
        if (detail || page != web.url || !site.readerLink(page, post.url)) return
        history = History(page, post, rows.filterIsInstance<Post>(),
            list.firstVisiblePosition, list.getChildAt(0)?.top ?: 0, expand)
        hide()
        web.loadUrl(post.url)
    }

    private fun openImages(post: Post, index: Int) {
        if (page != web.url || index !in post.images.indices) return
        gallery.show(post.images, index, post.poster)
    }

    private fun openMedia(post: Post) {
        if (page != web.url || view.parent == null) return
        if (!post.video) return openImages(post, 0)
        if (hideVideo) return
        if (detail && player) {
            expanded = true
            display()
            return
        }
        val token = generation
        val fallback: () -> Unit = {
            if (token == generation && page == web.url) {
                if (detail) hide() else openPost(post, expand = !post.direct)
            }
        }
        if (!post.direct || !video.show(post.videoUrl, post.embedUrl, post.gif, fallback)) fallback()
    }

    private fun restorePlayer() {
        if (player && !inPip && view.parent != null) display()
    }

    fun pause() {
        video.pause()
    }

    fun handleBack(): Boolean {
        if (cancelSearch()) return true
        if (!expanded) return false
        expanded = false
        display()
        return true
    }

    private fun icon(name: String, resource: Int, action: () -> Unit) = ImageButton(context).apply {
        contentDescription = name
        setImageResource(resource)
        setColorFilter(accent)
        setPadding(dp(12), dp(12), dp(12), dp(12))
        background = RippleDrawable(ColorStateList.valueOf(0x22777777), null, shape(ink, 24))
        layoutParams = LinearLayout.LayoutParams(dp(48), dp(48))
        setOnClickListener { action() }
    }

    private inner class SearchEditor : LinearLayout(web.context) {
        private val keyboard = context.getSystemService(InputMethodManager::class.java)
        private val clear = icon("Clear search", R.drawable.lucide_x) { reset() }
        private val field = EditText(web.context).apply {
            hint = "Search " + site.name
            setHintTextColor(secondary)
            setTextColor(ink)
            typeface = font
            textSize = 17f
            background = null
            setPadding(0, dp(10), 0, dp(10))
            minHeight = dp(48)
            inputType = InputType.TYPE_CLASS_TEXT
            setSingleLine()
            filters = arrayOf(InputFilter.LengthFilter(SEARCH_LIMIT))
            imeOptions = EditorInfo.IME_ACTION_SEARCH or EditorInfo.IME_FLAG_NO_EXTRACT_UI
            importantForAutofill = IMPORTANT_FOR_AUTOFILL_NO
            addTextChangedListener(object : TextWatcher {
                override fun beforeTextChanged(text: CharSequence?, start: Int, count: Int, after: Int) {}
                override fun onTextChanged(text: CharSequence?, start: Int, before: Int, count: Int) {}
                override fun afterTextChanged(text: Editable?) {
                    clear.visibility = if (text.isNullOrEmpty()) GONE else VISIBLE
                }
            })
            setOnEditorActionListener { _, action, event ->
                if (action == EditorInfo.IME_ACTION_SEARCH ||
                    event?.keyCode == KeyEvent.KEYCODE_ENTER && event.action == KeyEvent.ACTION_DOWN) {
                    submit()
                    true
                } else false
            }
        }
        init {
            visibility = GONE
            background = shape(soft, 28)
            gravity = Gravity.CENTER_VERTICAL
            addView(icon("Cancel search", R.drawable.lucide_arrow_left) { cancelSearch() })
            addView(field, LayoutParams(0, -2, 1f))
            addView(clear)
            addView(icon("Submit search", R.drawable.lucide_search) { submit() })
        }
        fun reset(value: String = "") {
            header.visibility = GONE
            empty.visibility = GONE
            visibility = VISIBLE
            field.setText(value)
            field.setSelection(field.length())
            field.requestFocus()
            field.post {
                if (field.isShown && field.hasFocus()) keyboard?.showSoftInput(field, InputMethodManager.SHOW_IMPLICIT)
            }
        }
        fun close() {
            keyboard?.hideSoftInputFromWindow(field.windowToken, 0)
            field.clearFocus()
            field.setText("")
            visibility = GONE
            header.visibility = VISIBLE
            if (rows.isEmpty()) empty.visibility = VISIBLE
        }
        private fun submit() {
            if (page != web.url) return
            val target = site.readerSearchUrl(page, field.text.toString()) ?: return
            hide()
            web.loadUrl(target)
        }
    }

    private val searchButton = if (site.name in searchFeeds)
        icon("Search " + site.name, R.drawable.lucide_search) { openSearch() } else null
    private val header = LinearLayout(context).apply {
        gravity = Gravity.CENTER_VERTICAL
        setPadding(dp(4), dp(10), 0, dp(10))
        addView(LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            addView(heading)
            addView(notice)
        }, LinearLayout.LayoutParams(0, -2, 1f))
        searchButton?.let { addView(it) }
        addView(button("Website").apply { setOnClickListener { website() } })
    }
    private val editor = if (site.name in searchFeeds) SearchEditor() else null
    private val emptyMessage = label(20f, 600, ink).apply { gravity = Gravity.CENTER }
    private val empty = LinearLayout(context).apply {
        visibility = View.GONE
        orientation = LinearLayout.VERTICAL
        gravity = Gravity.CENTER
        addView(emptyMessage)
        addView(button("Search " + site.name).apply { setOnClickListener { openSearch() } },
            LinearLayout.LayoutParams(-2, -2).apply { topMargin = dp(16) })
    }
    private val view = LinearLayout(context).apply {
        orientation = LinearLayout.VERTICAL
        setBackgroundColor(color("background", 0xf4f8f5))
        setPadding(dp(14), 0, dp(14), dp(8))
        addView(header, LinearLayout.LayoutParams(-1, -2))
        editor?.let { addView(it, LinearLayout.LayoutParams(-1, -2).apply { setMargins(0, dp(10), 0, dp(10)) }) }
        addView(empty, LinearLayout.LayoutParams(-1, 0, 1f))
        addView(list, LinearLayout.LayoutParams(-1, 0, 1f))
    }

    private fun openSearch() {
        editor?.reset(site.readerSearchQuery(page).orEmpty())
    }

    private fun cancelSearch(): Boolean {
        if (editor?.visibility != View.VISIBLE) return false
        editor.close()
        return true
    }

    // Keep one feed for Back. A reloaded feed may only have its first page in the DOM.
    private data class History(val page: String, val target: Post, val posts: List<Post>,
                               val position: Int, val offset: Int, val expand: Boolean)
    private var history: History? = null
    private var page = ""
    private var generation = 0
    private var pending: Runnable? = null
    private var thumbnailCheck: Runnable? = null
    private var busy = false
    private val originalAccessibility = web.importantForAccessibility
    private val resize = View.OnLayoutChangeListener { _, _, _, _, _, _, _, _, _ -> layoutPlayer() }

    /** Leave WebView attached so the site's video and signed-in session survive PiP. */
    private fun layoutPlayer() {
        val height = if (player && !inPip && !expanded) minOf(container.width * 9 / 16, container.height / 2) else 0
        val params = web.layoutParams
        val webHeight = if (height > 0) height else ViewGroup.LayoutParams.MATCH_PARENT
        if (params.height != webHeight) {
            params.height = webHeight
            web.layoutParams = params
        }
        val overlay = view.layoutParams as? FrameLayout.LayoutParams ?: return
        if (overlay.topMargin != height) {
            overlay.topMargin = height
            view.layoutParams = overlay
        }
    }

    private fun display() {
        view.visibility = if (inPip || expanded) View.GONE else View.VISIBLE
        web.importantForAccessibility = if (inPip || player) originalAccessibility
            else View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
        layoutPlayer()
        val token = generation
        val mode = if (inPip) "false" else if (player) "true" else "'cover'"
        web.evaluateJavascript("window.__impulseReaderPlayer?.($mode)") { success ->
            // A player may have disappeared during navigation. Keep the site usable.
            if (token == generation && mode == "true" && !inPip && success != "true") hide()
        }
    }

    fun pictureInPicture(pinned: Boolean) {
        inPip = pinned
        if (view.parent != null) display()
    }

    fun hide() {
        cancelSearch()
        generation++
        pending?.let(web::removeCallbacks)
        pending = null
        thumbnailCheck?.let(web::removeCallbacks)
        thumbnailCheck = null
        busy = false
        page = ""
        player = false
        expanded = false
        gallery.dismiss()
        video.release()
        detail = false
        if (view.parent != null) {
            container.removeOnLayoutChangeListener(resize)
            container.removeView(view)
            media.clear()
            layoutPlayer()
            web.evaluateJavascript("window.__impulseReaderPlayer?.(false)", null)
            web.importantForAccessibility = originalAccessibility
        }
        rows.clear()
        adapter.notifyDataSetChanged()
    }

    private fun pinnedWatch(url: String) = player && detail && view.parent != null && site.sameReaderWatch(page, url)

    fun beforeCosmeticUpdate() {
        // The page keeps its live player. Tearing down the overlay here would
        // resize the WebView twice and collapse an expanded watch session.
        if (!pinnedWatch(web.url.orEmpty())) hide()
    }

    fun navigate(url: String, manual: Boolean = false) {
        if (url == page && !manual) return
        if (!manual && pinnedWatch(url)) {
            page = url
            return
        }
        hide()
        if (!site.accepts(url)) return
        page = url
        val saved = history
        // A permalink may be opened directly, or Reader may be enabled on it.
        // Only feed navigation carries an additional post ID to verify.
        detail = site.readerDetailPage(url)
        if (!detail && saved?.page != page) history = null
        schedule(if (manual) 0L else 450L) { scan(0, false, manual) }
    }

    private fun schedule(delay: Long, run: () -> Unit) {
        pending = Runnable(run).also { web.postDelayed(it, delay) }
    }

    private fun readPost(item: JSONObject): Post? {
        val url = item.optString("url")
        val title = item.optString("title").take(if (detail) 4096 else 320)
        if (title.isBlank() || !site.readerLink(page, url)) return null
        val gif = item.optBoolean("gif")
        val video = item.optBoolean("video") && !(gif && hideImages)
        if (video && hideVideo) return null
        if (hideShorts && site.readerShortRoute(URI(url).rawPath)) return null
        val images = item.optJSONArray("images")
        val slides = if (images == null) emptyList() else readerSlides(site.name,
            List(minOf(images.length(), 20)) { images.optString(it) }, hideImages)
        val poster = item.optString("poster").takeIf { !hideImages && readerImageUrl(site.name, it) != null }
        val source = item.optString("videoUrl").takeIf { video && readerVideoUrl(site.name, it) != null }
        val embed = item.optString("embedUrl").takeIf { video && readerEmbedUrl(site.name, it) != null }
        return Post(url, item.optString("author").take(80), title,
            item.optString("summary").take(if (detail) 24000 else 280), item.optString("duration").take(12),
            item.optString("meta").take(180), video, gif, slides, poster, source, embed)
    }

    // YouTube mounts result titles first. Reuse the filtered feed scan without
    // scrolling the document, replacing posts or competing with Load more.
    private fun checkThumbnails(code: String, token: Int, first: Boolean = true) {
        if (site.name != "YouTube" || detail || options.optBoolean("hideImages") ||
            hideVideo || rows.none { it is Post && it.thumbnail == null }) return
        fun current() = generation == token && web.isAttachedToWindow && web.url == page &&
            !detail && !player && !inPip && !busy && more.isEnabled
        val check = Runnable {
            thumbnailCheck = null
            if (!current()) return@Runnable
            web.evaluateJavascript(code) { raw ->
                if (!current()) return@evaluateJavascript
                val data = runCatching { JSONObject(raw) }.getOrNull()
                val items = data?.takeIf { it.optString("page") == page && !it.optBoolean("detail") }
                    ?.optJSONArray("items")
                if (items != null) {
                    val images = HashMap<String, String>()
                    for (i in 0 until minOf(items.length(), 60)) {
                        val post = readPost(items.optJSONObject(i) ?: continue) ?: continue
                        post.thumbnail?.let { images[post.url] = it }
                    }
                    var changed = false
                    for (index in rows.indices) {
                        val post = rows[index] as? Post ?: continue
                        if (post.thumbnail != null) continue
                        val image = images[post.url] ?: continue
                        rows[index] = post.copy(images = listOf(image))
                        changed = true
                    }
                    if (changed) adapter.notifyDataSetChanged()
                }
                if (first) checkThumbnails(code, token, false)
            }
        }
        thumbnailCheck = check
        web.postDelayed(check, if (first) 1000L else 2000L)
    }

    private fun readDetail(data: JSONObject, post: Post): List<Entry> {
        val entries = arrayListOf<Entry>(post)
        if (!post.video) post.images.indices.forEach { entries.add(Photo(post, it)) }
        val comments = data.optJSONArray("comments")
        if (comments != null && !hideComments) {
            for (i in 0 until minOf(comments.length(), 150)) {
                val comment = comments.optJSONObject(i) ?: continue
                val body = comment.optString("body").take(5000)
                if (body.isNotBlank()) entries.add(Comment(comment.optString("author").take(80),
                    body, comment.optString("meta").take(160), comment.optInt("depth").coerceIn(0, 5)))
            }
        }
        return entries
    }

    private fun scan(attempt: Int, append: Boolean, manual: Boolean = false) {
        if (busy || page != web.url || !web.isAttachedToWindow) return
        busy = true
        more.isEnabled = false
        more.text = "Loading…"
        val token = generation
        options.put("detail", detail)
        options.put("target", if (detail) history?.target?.url else null)
        val scroll = append && attempt == 0 && !(detail && hideComments)
        val code = "($script)(\"${site.name}\",$scroll,$hideHome,$hideShorts,$options)"
        web.evaluateJavascript(code) { raw ->
            if (generation != token) return@evaluateJavascript
            busy = false
            if (page != web.url) return@evaluateJavascript hide()
            val data = runCatching { JSONObject(raw) }.getOrNull()?.takeIf {
                val source = it.optString("page")
                (source == page || pinnedWatch(source)) && it.optBoolean("detail") == detail
            }
            val items = data?.optJSONArray("items")
            if (detail && site.name == "Reddit" && hideShorts && data?.optBoolean("blockedVideo") == true) {
                if (view.parent != null) hide()
                Toast.makeText(context, "Video posts are hidden. Choose Show video posts in the site menu.",
                    Toast.LENGTH_LONG).show()
                return@evaluateJavascript
            }
            val before = rows.size
            val wasPlaying = player
            // Do not cover or pause an unmounted, embedded or unsupported player.
            val item = items?.optJSONObject(0)
            val postDetail = if (detail && item != null) readPost(item) else null
            val playback = if (detail) readerPlayback(
                feedVideo = history?.target?.video == true || wasPlaying,
                postVideo = item?.optBoolean("video") == true,
                gif = item?.optBoolean("gif") == true, player = data?.optBoolean("player") == true,
                hidden = hideVideo || hideImages && item?.optBoolean("gif") == true,
                direct = postDetail?.direct == true, attempt = attempt,
            ) else ReaderPlayback.TEXT
            if (playback == ReaderPlayback.WAIT) {
                schedule(650L * (attempt + 1)) { scan(attempt + 1, append, manual) }
                return@evaluateJavascript
            }
            if (playback == ReaderPlayback.WEBSITE) return@evaluateJavascript hide()
            if (!append && attempt == 0 && !detail && items != null && items.length() in 1..3) {
                schedule(800L) { scan(1, false, manual) }
                return@evaluateJavascript
            }
            if (detail) {
                if (data != null && postDetail != null) {
                    rows.clear()
                    rows.addAll(readDetail(data, postDetail))
                    player = playback == ReaderPlayback.PLAYER
                    if (!player) expanded = false
                }
            } else if (items != null) {
                val seen = rows.filterIsInstance<Post>().mapTo(HashSet()) { it.url }
                for (i in 0 until minOf(items.length(), 60)) {
                    val post = readPost(items.optJSONObject(i) ?: continue) ?: continue
                    if (seen.add(post.url)) rows.add(post)
                    if (rows.size >= 300) break
                }
            }
            if (before == rows.size && (items != null || detail) && attempt < 3 &&
                data?.optBoolean("emptyResults") != true) {
                schedule(650L * (attempt + 1)) { scan(attempt + 1, append, manual) }
                return@evaluateJavascript
            }
            val query = site.readerSearchQuery(page)
            sideThumbnails = site.name == "Reddit" && !detail && query != null
            val emptyHome = site.name == "YouTube" && !hideHome && site.searchSource(page)?.rawPath == "/"
            if (rows.isEmpty() && (data?.optBoolean("emptyResults") != true || detail ||
                    !emptyHome && query == null)) {
                if (manual) Toast.makeText(context, "Showing the website. Reader is unavailable here.",
                    Toast.LENGTH_SHORT).show()
                return@evaluateJavascript
            }
            val saved = history?.takeIf { it.page == page && rows.isNotEmpty() }
            if (saved != null) {
                // Restore pagination only after a valid feed from the same session reappears.
                val current = rows.filterIsInstance<Post>().associateBy { it.url }
                if (saved.posts.any { it.url in current }) {
                    rows.clear()
                    rows.addAll(saved.posts.map { current[it.url] ?: it })
                }
                history = null
            }
            more.isEnabled = rows.size < 300
            more.text = when {
                detail && hideComments -> "Refresh post"
                detail && rows.any { it is Comment } -> "Load more comments"
                detail -> "Check for comments"
                rows.size >= 300 -> "Open Website to continue"
                before == rows.size -> "Check for more posts"
                else -> "Load more"
            }
            empty.visibility = if (rows.isEmpty()) View.VISIBLE else View.GONE
            list.visibility = if (rows.isEmpty()) View.GONE else View.VISIBLE
            emptyMessage.text = if (emptyHome) "Find a video to watch" else "No results found"
            searchButton?.visibility = if (rows.isEmpty()) View.GONE else View.VISIBLE
            heading.text = query ?: when {
                !detail -> "Reader"
                site.name == "YouTube" -> "Video"
                else -> "Post"
            }
            notice.show(if (detail) "" else site.readerVideoNotice(hideShorts, hideVideo))
            adapter.notifyDataSetChanged()
            if (view.parent == null) {
                expanded = player && history?.expand == true
                container.addView(view, FrameLayout.LayoutParams(-1, -1))
                container.addOnLayoutChangeListener(resize)
                display()
                if (saved != null) list.setSelectionFromTop(saved.position.coerceAtMost(rows.lastIndex), saved.offset)
                else list.setSelection(0)
                if (!append) checkThumbnails(code, token)
                if (playback == ReaderPlayback.MEDIA && postDetail != null && history?.expand == true) {
                    history = history?.copy(expand = false)
                    openMedia(postDetail)
                }
            } else if (player || wasPlaying) display()
        }
    }
}
