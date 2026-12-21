package org.impulse.social

import android.animation.Animator
import android.animation.AnimatorListenerAdapter
import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.app.Activity
import android.app.Dialog
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.drawable.Animatable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.view.GestureDetector
import android.view.Gravity
import android.view.MotionEvent
import android.view.ScaleGestureDetector
import android.view.View
import android.view.animation.DecelerateInterpolator
import android.widget.FrameLayout
import android.widget.ImageButton
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import kotlin.math.abs

/** Preserve the point under the fingers, then clamp to the scaled FIT_CENTER image. */
internal fun galleryOffset(offset: Float, focus: Float, ratio: Float, size: Float, viewport: Int): Float {
    val limit = ((size - viewport) / 2f).coerceAtLeast(0f)
    return (focus + (offset - focus) * ratio).coerceIn(-limit, limit)
}

internal fun gallerySwipe(distance: Float, width: Int, velocity: Float, density: Float): Boolean =
    width > 0 && (abs(distance) >= width * .22f ||
        abs(distance) > 16 * density && distance * velocity > 0 && abs(velocity) > 500 * density)

/** The gallery shares the Reader's filtered cache. Only the current and incoming pages have views. */
internal class ReaderGallery(
    private val activity: Activity,
    private val media: ReaderMedia,
    private val gray: Boolean,
    private val allowAnimation: Boolean = true,
    private val onDismiss: () -> Unit = {},
) {
    private var active: Viewer? = null
    val isShowing get() = active?.isShowing == true

    fun show(images: List<String>, index: Int, poster: String? = null) {
        if (images.isEmpty() || isShowing || activity.isFinishing || activity.isDestroyed) return
        val urls = images.take(20)
        val viewer = Viewer(urls, index.coerceIn(urls.indices), poster)
        active = viewer
        viewer.show()
    }

    fun dismiss() { active?.dismiss() }

    private inner class Viewer(
        val urls: List<String>, index: Int, val poster: String?,
    ) : Dialog(activity, android.R.style.Theme_Material_NoActionBar_Fullscreen) {
        private val density = context.resources.displayMetrics.density
        private fun dp(n: Int) = (n * density + .5f).toInt()
        private val stage = FrameLayout(context)
        private val controls = FrameLayout(context)
        private var current = Page(index)
        private val dots = LinearLayout(context).apply { gravity = Gravity.CENTER }
        private val count = label("").apply {
            accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
            background = pill()
            setPadding(dp(16), 0, dp(16), 0)
        }
        private val previous = icon(R.drawable.lucide_arrow_left, "Previous image") { step(-1) }
        private val next = icon(R.drawable.lucide_arrow_left, "Next image") { step(1) }.apply { rotation = 180f }
        private val playback = icon(R.drawable.lucide_play, "Play animation") {
            current.playing = (current.image.drawable as? Animatable)?.isRunning != true
            refreshPlayback()
        }
        private val navigation = LinearLayout(context).apply {
            gravity = Gravity.CENTER
            background = pill()
            addView(previous, dp(48), dp(48))
            addView(dots, -2, dp(48))
            addView(next, dp(48), dp(48))
        }
        private var incoming: Page? = null
        private var transition: ValueAnimator? = null
        private var zoom = 1f
        private var velocity = 0f
        private var multiple = false
        private var disposed = false

        private fun pill(color: Int = 0xd92b2d30.toInt()) = GradientDrawable().apply {
            cornerRadius = dp(28).toFloat()
            setColor(color)
        }

        private fun label(value: String) = TextView(context).apply {
            text = value
            typeface = BrowserRuntime.assets(activity).font
            fontVariationSettings = "'wght' 600"
            textSize = 15f
            setTextColor(Color.WHITE)
            gravity = Gravity.CENTER
        }

        private fun icon(id: Int, description: String, action: () -> Unit) = ImageButton(context).apply {
            setImageResource(id)
            setColorFilter(Color.WHITE)
            contentDescription = description
            background = RippleDrawable(ColorStateList.valueOf(0x44ffffff), pill(), null)
            setPadding(dp(12), dp(12), dp(12), dp(12))
            setOnClickListener { action() }
        }

        private inner class Page(val position: Int) {
            val root = FrameLayout(context)
            val image = ReaderImageView(context).apply {
                scaleType = ImageView.ScaleType.FIT_CENTER
                contentDescription = "Image ${position + 1} of ${urls.size}"
            }
            var playing = allowAnimation
            private val progress = ProgressBar(context).apply { indeterminateTintList = ColorStateList.valueOf(Color.WHITE) }
            private val retry = label("Retry image").apply {
                background = RippleDrawable(ColorStateList.valueOf(0x44ffffff), pill(), null)
                setPadding(dp(24), 0, dp(24), 0)
                setOnClickListener { media.release(image); load() }
            }

            init {
                root.addView(image, -1, -1)
                root.addView(progress, FrameLayout.LayoutParams(dp(32), dp(32), Gravity.CENTER))
                root.addView(retry, FrameLayout.LayoutParams(-2, dp(48), Gravity.CENTER))
                stage.addView(root, -1, -1)
            }

            fun load() {
                progress.visibility = View.VISIBLE
                retry.visibility = View.GONE
                media.bind(image, urls[position], gray, allowAnimation = false,
                    poster = poster.takeIf { position == 0 }, onReady = { success ->
                        progress.visibility = View.GONE
                        retry.visibility = if (success) View.GONE else View.VISIBLE
                        if (current === this) refreshPlayback()
                    })
            }

            fun release() {
                media.release(image)
                stage.removeView(root)
            }
        }

        private fun refreshPlayback() {
            current.image.play(current.playing && window?.decorView?.hasWindowFocus() == true)
            playback.visibility = if (current.image.drawable is Animatable) View.VISIBLE else View.GONE
            playback.contentDescription = if (current.playing) "Pause animation" else "Play animation"
            playback.setImageResource(if (current.playing) R.drawable.lucide_gallery_pause else R.drawable.lucide_play)
        }

        override fun onWindowFocusChanged(hasFocus: Boolean) {
            super.onWindowFocusChanged(hasFocus)
            if (!disposed) refreshPlayback()
        }

        private fun updateControls() {
            val index = current.position
            count.text = "${index + 1} / ${urls.size}"
            count.visibility = if (urls.size > 1) View.VISIBLE else View.GONE
            navigation.visibility = count.visibility
            previous.isEnabled = index > 0
            next.isEnabled = index < urls.lastIndex
            for (button in listOf(previous, next)) button.alpha = if (button.isEnabled) 1f else .35f
            dots.removeAllViews()
            val start = (index - 3).coerceIn(0, (urls.size - 7).coerceAtLeast(0))
            for (i in start until minOf(start + 7, urls.size)) {
                val dot = View(context).apply { background = pill(if (i == index) Color.WHITE else 0x66ffffff) }
                dots.addView(dot, LinearLayout.LayoutParams(dp(if (i == index) 18 else 6), dp(6)).apply {
                    setMargins(dp(3), 0, dp(3), 0)
                })
            }
            refreshPlayback()
        }

        private fun transform(scale: Float, x: Float, y: Float, dx: Float = 0f, dy: Float = 0f) {
            val image = current.image
            val drawable = image.drawable ?: return
            val w = drawable.intrinsicWidth.coerceAtLeast(1)
            val h = drawable.intrinsicHeight.coerceAtLeast(1)
            val fit = minOf(stage.width.toFloat() / w, stage.height.toFloat() / h)
            val target = scale.coerceIn(1f, 5f)
            val ratio = target / zoom
            image.translationX = galleryOffset(image.translationX + dx, x - stage.width / 2f, ratio, w * fit * target, stage.width)
            image.translationY = galleryOffset(image.translationY + dy, y - stage.height / 2f, ratio, h * fit * target, stage.height)
            image.scaleX = target
            image.scaleY = target
            zoom = target
        }

        private fun animate(from: Float, to: Float, tick: (Float) -> Unit, finish: () -> Unit = {}) {
            val animator = ValueAnimator.ofFloat(from, to)
            transition = animator
            animator.duration = 210
            animator.interpolator = DecelerateInterpolator()
            animator.addUpdateListener { tick(it.animatedValue as Float) }
            animator.addListener(object : AnimatorListenerAdapter() {
                override fun onAnimationEnd(animation: Animator) {
                    transition = null
                    finish()
                }
            })
            animator.start()
        }

        private fun reset() {
            transition?.removeAllListeners()
            transition?.cancel()
            transition = null
            incoming?.release()
            incoming = null
            current.root.translationX = 0f
            transform(1f, 0f, 0f)
        }

        private fun move(offset: Float) {
            current.root.translationX = offset
            incoming?.let { it.root.translationX = offset + (it.position - current.position) * stage.width }
        }

        private fun prepare(direction: Int) {
            val position = current.position + direction
            if (incoming?.position == position) return
            incoming?.release()
            incoming = if (position in urls.indices) Page(position).also { it.load() } else null
        }

        private fun settle(advance: Boolean) {
            val page = incoming
            val target = if (advance && page != null) (current.position - page.position) * stage.width.toFloat() else 0f
            animate(current.root.translationX, target, ::move) {
                if (page != null && target != 0f) {
                    current.release()
                    current = page
                    zoom = 1f
                    updateControls()
                } else page?.release()
                incoming = null
            }
        }

        private fun step(direction: Int) {
            if (transition != null) return
            prepare(direction)
            move(0f)
            settle(true)
        }

        private val scale = ScaleGestureDetector(context, object : ScaleGestureDetector.SimpleOnScaleGestureListener() {
            override fun onScale(detector: ScaleGestureDetector): Boolean {
                transform(zoom * detector.scaleFactor, detector.focusX, detector.focusY)
                return true
            }
        }).apply { isQuickScaleEnabled = false }

        private val gestures = GestureDetector(context, object : GestureDetector.SimpleOnGestureListener() {
            override fun onDown(e: MotionEvent) = true
            override fun onSingleTapConfirmed(e: MotionEvent): Boolean {
                controls.visibility = if (controls.visibility == View.VISIBLE) View.INVISIBLE else View.VISIBLE
                return true
            }
            override fun onDoubleTap(e: MotionEvent): Boolean {
                val x = e.x
                val y = e.y
                animate(zoom, if (zoom > 1f) 1f else 2.5f, { transform(it, x, y) })
                return true
            }
            override fun onScroll(e1: MotionEvent?, e2: MotionEvent, distanceX: Float, distanceY: Float): Boolean {
                if (multiple || transition != null) return true
                if (zoom > 1f) {
                    transform(zoom, 0f, 0f, -distanceX, -distanceY)
                } else if (urls.size > 1) {
                    val offset = current.root.translationX - distanceX
                    prepare(if (offset < 0) 1 else -1)
                    move(if (incoming == null) offset * .3f else offset.coerceIn(-stage.width.toFloat(), stage.width.toFloat()))
                }
                return true
            }
            override fun onFling(e1: MotionEvent?, e2: MotionEvent, velocityX: Float, velocityY: Float): Boolean {
                velocity = velocityX
                return true
            }
        })

        private fun touch(event: MotionEvent): Boolean {
            if (disposed || transition != null) return true
            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN -> { multiple = false; velocity = 0f }
                MotionEvent.ACTION_POINTER_DOWN -> {
                    if (current.root.translationX != 0f) reset()
                    multiple = true
                }
            }
            scale.onTouchEvent(event)
            gestures.onTouchEvent(event)
            val offset = current.root.translationX
            if (offset != 0f || incoming != null) {
                when (event.actionMasked) {
                    MotionEvent.ACTION_UP -> settle(gallerySwipe(offset, stage.width, velocity, density))
                    MotionEvent.ACTION_CANCEL -> settle(false)
                }
            }
            return true
        }

        @SuppressLint("ClickableViewAccessibility")
        override fun onCreate(state: android.os.Bundle?) {
            super.onCreate(state)
            setOwnerActivity(activity)
            val root = FrameLayout(context).apply {
                setBackgroundColor(0xff101113.toInt())
                addView(stage, -1, -1)
                addView(controls, -1, -1)
            }
            controls.setPadding(dp(12), dp(12), dp(12), dp(16))
            controls.addView(icon(R.drawable.lucide_x, "Close gallery") { dismiss() },
                FrameLayout.LayoutParams(dp(48), dp(48), Gravity.TOP or Gravity.END))
            controls.addView(playback, FrameLayout.LayoutParams(dp(48), dp(48), Gravity.TOP or Gravity.START))
            controls.addView(count, FrameLayout.LayoutParams(-2, dp(40), Gravity.TOP or Gravity.CENTER_HORIZONTAL)
                .apply { topMargin = dp(4) })
            controls.addView(navigation, FrameLayout.LayoutParams(-2, dp(48), Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL))
            stage.setOnTouchListener { _, event -> touch(event) }
            stage.addOnLayoutChangeListener { _, l, t, r, b, ol, ot, oldRight, ob ->
                if (r - l != oldRight - ol || b - t != ob - ot) reset()
            }
            setContentView(root)
            window?.let { w ->
                w.setLayout(-1, -1)
                WindowCompat.setDecorFitsSystemWindows(w, false)
                WindowCompat.getInsetsController(w, root).apply {
                    systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                    hide(WindowInsetsCompat.Type.systemBars())
                }
            }
            ViewCompat.setOnApplyWindowInsetsListener(root) { _, insets ->
                val safe = insets.getInsets(WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.systemBars())
                controls.setPadding(safe.left + dp(12), safe.top + dp(12), safe.right + dp(12), safe.bottom + dp(16))
                insets
            }
            setOnDismissListener {
                if (active === this) {
                    active = null
                    onDismiss()
                }
            }
            updateControls()
            current.load()
        }

        override fun onStop() {
            disposed = true
            reset()
            current.release()
            super.onStop()
        }
    }
}
