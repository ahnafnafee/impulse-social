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
import android.os.PowerManager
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
        html, body { background:black!important; overflow:hidden!important; }
        [data-impulse-pip="parent"] > :not([data-impulse-pip]) {
            visibility:hidden!important; pointer-events:none!important;
        }
        [data-impulse-pip="parent"] {
            transform:none!important; translate:none!important; scale:none!important;
            perspective:none!important; filter:none!important; contain:none!important;
            will-change:auto!important; clip-path:none!important; overflow:visible!important;
            container-type:normal!important; visibility:visible!important;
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
    function resume(player) {
        if (window.__impulseResume) window.__impulseResume(player);
        else player.play().catch(() => {});
    }
    const eligible = v => !v.ended && !v.error && v.isConnected !== false &&
        !v.hasAttribute("data-impulse-ad") && !v.closest(".ad-showing,.ad-interrupting");
    // During an Android resize the site can call pause() on the same live
    // player. Distinguish that script call from a browser pause (audio focus,
    // native controls), without changing any other media or its prototype.
    let transition;
    function cancel() {
        if (!transition) return;
        const {player, pause, own, retry, expiry} = transition;
        transition = null;
        clearTimeout(retry);
        clearTimeout(expiry);
        if (player.pause === pause) {
            if (own) Object.defineProperty(player, "pause", own);
            else delete player.pause;
        }
    }
    function protect(confirmed = true) {
        if (transition || !video || video.paused || !eligible(video) || typeof setTimeout !== "function") return;
        const player = video, src = video.currentSrc, url = location.href;
        const original = player.pause, own = Object.getOwnPropertyDescriptor(player, "pause");
        const same = () => player === video && eligible(player) &&
            player.currentSrc === src && location.href === url;
        let attempts = 0;
        // Home may lead to the lock screen or another activity instead of
        // PiP. Wait for Android's confirmation before attempting a resume.
        function schedule() {
            if (!confirmed || !guard.pending || guard.retry) return;
            guard.retry = setTimeout(() => {
                guard.pending = false;
                guard.retry = null;
                if (guard === transition && same() && !document.hidden && player.paused) resume(player);
                update();
            }, 180);
        }
        function pause() {
            if (this === player && guard === transition && !guard.pending && !player.paused && same() && attempts < 2) {
                attempts++;
                guard.pending = true;
                schedule();
            }
            return original.call(this);
        }
        try {
            Object.defineProperty(player, "pause", {value:pause, configurable:true, writable:true});
        } catch { return; }
        const guard = {player, own, pause, confirm() { confirmed = true; schedule(); },
            expiry:setTimeout(() => { cancel(); update(); }, 2000)};
        transition = guard;
    }
    function update(event) {
        if (event?.type === "error" && event.target !== video) return;
        if (video && event?.target === video && (["ended","error","emptied"].includes(event.type) ||
            (event.type === "pause" && video.paused && !transition?.pending))) cancel();
        // Do not pop out muted hover previews on Home or in search results.
        const watching = /^\/(watch|shorts|live|embed)(\/|$)/.test(location.pathname);
        const next = watching && Array.from(document.querySelectorAll("video"))
            .find(v => !v.paused && v.videoWidth && v.videoHeight && eligible(v));
        if (!watching || (video && !eligible(video))) cancel();
        if (!watching && video) {
            video = null;
            if (pinned) clear();
        }
        if (next && next !== video) {
            cancel();
            video = next;
            if (pinned) focus();
        }
        if (!next && transition?.pending) return;
        const state = next ? "video:" + next.videoWidth + ":" + next.videoHeight : "video:off";
        if (last !== state) {
            last = state;
            window.impulsePlayback.postMessage(state);
        }
    }
    window.__impulsePip = action => {
        if (action === "prepare") {
            protect(false);
            return;
        }
        if (action === "enter") {
            if (pinned) return;
            pinned = true;
            protect();
            transition?.confirm();
            focus();
            return;
        }
        if (action === "exit") {
            pinned = false;
            // Expansion can begin while the site's resize pause is pending.
            if (!transition?.pending) {
                cancel();
                protect();
            }
            clear();
            return;
        }
        cancel();
        if (action === "play" && video) {
            if (eligible(video)) resume(video);
            return;
        }
        if (action === "pause") video?.pause();
        update();
    };
    window.addEventListener?.("resize", () => { if (pinned) protect(); }, true);
    for (const event of ["pointerdown","keydown","click","yt-navigate-start","pagehide"])
        window.addEventListener?.(event, e => {
            if (transition && (e.isTrusted || e.type === "yt-navigate-start")) {
                cancel();
                update();
            }
        }, true);
    for (const event of ["playing","pause","ended","error","emptied","loadedmetadata","resize",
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
    private var preparing = false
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

    fun prepare() {
        if (auto) beginTransition()
    }

    private fun beginTransition() {
        if (inPip || preparing) return
        preparing = true
        web.pipVisible = true
        send("prepare")
    }

    fun started() {
        if (activity.isInPictureInPictureMode) web.pipVisible = true
    }

    fun resumed() {
        if (preparing && !activity.isInPictureInPictureMode) stopped()
    }

    fun stopped() {
        // Some devices report a transient stop while the PiP window is
        // attaching. A screen-off stop, however, should obey background play.
        if (activity.isInPictureInPictureMode &&
            activity.getSystemService(PowerManager::class.java).isInteractive) return
        preparing = false
        send("cancel")
        web.pipVisible = false
    }

    fun enter(): Boolean {
        if (!playing || activity.isFinishing || activity.isInPictureInPictureMode) return false
        beginTransition()
        val entered = runCatching { activity.enterPictureInPictureMode(params()) }.getOrDefault(false)
        if (!entered) stopped()
        return entered
    }

    fun leaving() {
        if (Build.VERSION.SDK_INT < 31 && auto) enter() else prepare()
    }

    private fun send(command: String) {
        web.evaluateJavascript("window.__impulsePip?.('$command')", null)
    }

    fun modeChanged(pinned: Boolean) {
        preparing = false
        web.pipVisible = pinned
        inPip = pinned
        send(if (pinned) "enter" else "exit")
        // Supply the control after the system has attached the PiP menu.
        publish()
    }

    fun dispose() {
        web.pipVisible = false
        activity.unregisterReceiver(receiver)
    }

    companion object {
        fun supported(context: Context) =
            context.packageManager.hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE) &&
                WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)
    }
}
