package org.impulse.social

import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.graphics.drawable.GradientDrawable
import android.util.Log
import android.view.View
import android.view.ViewGroup
import android.view.ViewTreeObserver
import android.webkit.WebView
import android.widget.TextView

/** Check app-owned layouts on change. Never record text, URLs or page contents. */
internal object UiAudit {
    fun observe(root: View, area: String) {
        val minimum = 48 * root.resources.displayMetrics.density - 1
        var previous: Set<String>? = null
        val listener = ViewTreeObserver.OnGlobalLayoutListener {
            val issues = mutableSetOf<String>()
            fun inspect(view: View, path: String, parentColor: Int?) {
                if (view is WebView || view.visibility != View.VISIBLE) return
                if (view.isClickable && (view.width < minimum || view.height < minimum))
                    issues.add("$path touch target below 48dp")
                val color = when (val bg = view.background) {
                    is GradientDrawable -> bg.color?.defaultColor
                    is ColorDrawable -> bg.color
                    null -> parentColor
                    else -> null
                }
                if (view is TextView) {
                    val layout = view.layout
                    if (layout != null && layout.height > view.height -
                        view.compoundPaddingTop - view.compoundPaddingBottom + 1)
                        issues.add("$path clipped text")
                    if (color != null && Color.alpha(color) == 255 && view.isEnabled) {
                        val a = Color.luminance(color)
                        val b = Color.luminance(view.currentTextColor)
                        if ((maxOf(a, b) + .05) / (minOf(a, b) + .05) < 4.5)
                            issues.add("$path text contrast below 4.5")
                    }
                }
                if (view is ViewGroup) {
                    for (i in 0 until view.childCount) inspect(view.getChildAt(i), "$path/$i", color)
                }
            }
            inspect(root, area, (root.parent as? View)?.let { (it.background as? ColorDrawable)?.color })
            if (previous != issues) {
                if (issues.isEmpty()) Log.d("ImpulseUiAudit", "$area layout checks passed")
                else Log.w("ImpulseUiAudit", issues.joinToString())
                previous = issues
            }
        }
        root.viewTreeObserver.addOnGlobalLayoutListener(listener)
        root.addOnAttachStateChangeListener(object : View.OnAttachStateChangeListener {
            override fun onViewAttachedToWindow(v: View) = Unit
            override fun onViewDetachedFromWindow(v: View) {
                v.viewTreeObserver.removeOnGlobalLayoutListener(listener)
                v.removeOnAttachStateChangeListener(this)
            }
        })
    }
}
