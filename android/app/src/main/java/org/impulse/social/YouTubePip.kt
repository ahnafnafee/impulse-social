package org.impulse.social

import android.app.Activity
import android.app.PendingIntent
import android.app.PictureInPictureParams
import android.app.RemoteAction
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.graphics.drawable.Icon
import android.os.Build
import android.util.Rational
import androidx.core.content.ContextCompat
import androidx.webkit.WebViewFeature

// Keep the original player attached. Moving a video to another parent can
// interrupt its media source, and changing pages loses the playback position.
internal const val PIP_EVENTS = """
if (window.impulsePlayback && !window.__impulsePip) {
    let video, style, pinned = false, last = "";
    const mark = "data-impulse-pip";
    const css = `
        html, body { background:black!important; }
        body * { visibility:hidden!important; }
        [data-impulse-pip="parent"] {
            transform:none!important; translate:none!important; scale:none!important;
            perspective:none!important; filter:none!important; contain:none!important;
            will-change:auto!important; clip-path:none!important; overflow:visible!important;
        }
        video[data-impulse-pip="video"] {
            visibility:visible!important; position:fixed!important; inset:0!important;
            width:100vw!important; height:100vh!important; max-width:none!important;
            max-height:none!important; margin:0!important; transform:none!important;
            z-index:2147483647!important; object-fit:contain!important; background:black!important;
        }`;
    const clear = () => {
        style?.remove();
        style = null;
        document.querySelectorAll("[" + mark + "]").forEach(n => n.removeAttribute(mark));
    };
    function focus() {
        clear();
        if (!pinned || !video) return;
        style = document.createElement("style");
        style.className = "darkreader";
        style.textContent = css;
        document.head.append(style);
        for (let p = video.parentElement; p; p = p.parentElement) p.setAttribute(mark, "parent");
        video.setAttribute(mark, "video");
    }
    function update() {
        // Do not pop out muted hover previews on Home or in search results.
        const watching = /^\/(watch|shorts|live|embed)(\/|$)/.test(location.pathname);
        const next = watching && Array.from(document.querySelectorAll("video"))
            .find(v => !v.paused && !v.ended && v.videoWidth && v.videoHeight &&
                !v.hasAttribute("data-impulse-ad") && !v.closest(".ad-showing,.ad-interrupting"));
        if (next && next !== video) {
            video = next;
            if (pinned) focus();
        }
        const state = next ? "video:" + next.videoWidth + ":" + next.videoHeight : "video:off";
        if (last !== state) {
            last = state;
            window.impulsePlayback.postMessage(state);
        }
    }
    window.__impulsePip = action => {
        if (action === "play" && video) {
            if (window.__impulseResume) window.__impulseResume(video);
            else video.play().catch(() => {});
            return;
        }
        if (action === "pause") return video?.pause();
        pinned = action === "enter";
        focus();
    };
    for (const event of ["playing","pause","ended","emptied","loadedmetadata","resize",
                         "yt-navigate-finish","yt-page-data-updated"])
        document.addEventListener(event, update, true);
    update();
}
"""

internal data class VideoSize(val width: Int, val height: Int) {
    companion object {
        fun parse(message: String): VideoSize? {
            if (message.length > 17 || !message.startsWith("video:")) return null
            val parts = message.split(':')
            if (parts.size != 3) return null
            val w = parts[1].toIntOrNull() ?: return null
            val h = parts[2].toIntOrNull() ?: return null
            return if (w in 1..16384 && h in 1..16384) VideoSize(w, h) else null
        }
    }

    // Stay inside Android's standard PiP bounds for ultrawide or tall videos.
    val ratio get() = (width.toDouble() / height).coerceIn(1.0 / 2.39, 2.39)
}

internal class YouTubePip(
    private val activity: Activity,
    private val web: PlaybackView,
    private val automatic: Boolean
) {
    private val action = activity.packageName + ".PIP_TOGGLE"
    private var size = VideoSize(16, 9)
    private var inPip = false
    var playing = false
        private set
    var dialogOpen = false
        set(value) {
            if (field == value) return
            field = value
            publish()
        }
    private val auto get() = automatic && playing && !dialogOpen && !activity.isFinishing
    private val receiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            if (intent.action == action && activity.isInPictureInPictureMode) {
                send(if (playing) "pause" else "play")
            }
        }
    }

    init {
        ContextCompat.registerReceiver(activity, receiver, IntentFilter(action), ContextCompat.RECEIVER_NOT_EXPORTED)
    }

    private fun control(): RemoteAction {
        val label = if (playing) "Pause" else "Play"
        val icon = if (playing) android.R.drawable.ic_media_pause else android.R.drawable.ic_media_play
        val toggle = PendingIntent.getBroadcast(activity, 0, Intent(action).setPackage(activity.packageName),
            PendingIntent.FLAG_IMMUTABLE)
        return RemoteAction(Icon.createWithResource(activity, icon), label, label, toggle)
    }

    private fun params() = PictureInPictureParams.Builder().apply {
        setAspectRatio(Rational((size.ratio * 10000).toInt(), 10000))
        setActions(if (inPip) listOf(control()) else emptyList())
        if (Build.VERSION.SDK_INT >= 31) setAutoEnterEnabled(auto)
    }.build()

    fun video(next: VideoSize?) {
        if (next == null && !playing || next == size && playing) return
        if (next != null && !playing && inPip) send("enter")
        playing = next != null
        if (next != null) size = next
        publish()
    }

    private fun publish() {
        if (!activity.isFinishing && !activity.isDestroyed) {
            runCatching { activity.setPictureInPictureParams(params()) }
        }
    }

    fun enter(): Boolean = playing && !activity.isFinishing && !activity.isInPictureInPictureMode &&
        runCatching { activity.enterPictureInPictureMode(params()) }.getOrDefault(false)

    fun leaving() {
        if (Build.VERSION.SDK_INT < 31 && auto) enter()
    }

    private fun send(command: String) {
        web.evaluateJavascript("window.__impulsePip?.('$command')", null)
    }

    fun modeChanged(pinned: Boolean) {
        inPip = pinned
        send(if (pinned) "enter" else "exit")
        // Supply the control after the system has attached the PiP menu.
        publish()
    }

    fun dispose() = activity.unregisterReceiver(receiver)

    companion object {
        fun supported(context: Context) =
            context.packageManager.hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE) &&
                WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)
    }
}
