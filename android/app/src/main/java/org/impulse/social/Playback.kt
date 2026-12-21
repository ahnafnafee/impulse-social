package org.impulse.social

import android.app.*
import android.content.Context
import android.content.Intent
import android.media.MediaMetadata
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.webkit.WebView
import androidx.webkit.WebMessageCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import java.lang.ref.WeakReference

private val videoOrigins = setOf("https://www.youtube.com", "https://m.youtube.com", "https://youtube.com")

// The only messages accepted from the main YouTube frame are play state changes.
internal const val PLAYBACK_EVENTS = """
if (window.impulsePlayback) {
    let last = false;
    const update = () => {
        const active = Array.from(document.querySelectorAll("video,audio"))
            .some(m => !m.paused && !m.ended && !m.muted && m.volume > 0);
        if (active !== last) {
            last = active;
            window.impulsePlayback.postMessage(active ? "playing" : "paused");
        }
    };
    for (const event of ["playing","pause","ended","volumechange","emptied"])
        document.addEventListener(event, update, true);
    update();
}
"""

internal class PlaybackView(context: Context) : WebView(context) {
    var active = false
        private set
    var started = false
        private set
    // Even a muted PiP video without a foreground service is a visible page.
    var pipVisible = false
        set(value) {
            if (field == value) return
            field = value
            if (!started && windowVisibility != VISIBLE) {
                super.onWindowVisibilityChanged(if (value) VISIBLE else windowVisibility)
            }
        }
    private val retire = Runnable { stopPlayback() }

    fun bindPlayback(background: Boolean, pip: YouTubePip?) {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return
        WebViewCompat.addWebMessageListener(this, "impulsePlayback", videoOrigins) { _, message, origin, main, _ ->
            if (!main || origin.toString() !in videoOrigins || !isAttachedToWindow ||
                message.type != WebMessageCompat.TYPE_STRING) return@addWebMessageListener
            val state = message.data ?: return@addWebMessageListener
            if (state.startsWith("video:")) {
                if (state == "video:off") pip?.video(null)
                else VideoSize.parse(state)?.let { pip?.video(it) }
                return@addWebMessageListener
            }
            if (!background) return@addWebMessageListener
            when (state) {
                "playing" -> {
                    if (active || (!started && windowVisibility != VISIBLE)) return@addWebMessageListener
                    removeCallbacks(retire)
                    active = true
                    if (!started) {
                        PlaybackService.source = WeakReference(this)
                        started = runCatching {
                            context.startForegroundService(Intent(context, PlaybackService::class.java)) != null
                        }.getOrDefault(false)
                    }
                    PlaybackService.instance?.update(true)
                }
                "paused" -> if (active) {
                    active = false
                    if (!started) return@addWebMessageListener
                    PlaybackService.instance?.update(false)
                    removeCallbacks(retire)
                    postDelayed(retire, 30_000)
                }
            }
        }
    }

    fun stopPlayback() {
        removeCallbacks(retire)
        active = false
        if (PlaybackService.source.get() === this) {
            PlaybackService.source.clear()
            if (started) context.stopService(Intent(context, PlaybackService::class.java))
        }
        started = false
        if (!pipVisible && windowVisibility != VISIBLE) super.onWindowVisibilityChanged(windowVisibility)
    }

    override fun onWindowVisibilityChanged(visibility: Int) {
        // Chromium suspends the page when the Activity's window is hidden.
        if ((!started && !pipVisible) || visibility == VISIBLE) super.onWindowVisibilityChanged(visibility)
    }
}

class PlaybackService : Service() {
    internal companion object {
        var source = WeakReference<PlaybackView>(null)
        var instance: PlaybackService? = null
    }
    private lateinit var session: MediaSession
    override fun onBind(intent: Intent?) = null
    override fun onCreate() {
        super.onCreate()
        getSystemService(NotificationManager::class.java).createNotificationChannel(
            NotificationChannel("playback", "Background playback", NotificationManager.IMPORTANCE_LOW))
        session = MediaSession(this, "Impulse playback").apply {
            setMetadata(MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE, "YouTube").build())
            setCallback(object : MediaSession.Callback() {
                override fun onPause() = control("pause")
                override fun onPlay() = control("play")
            }, Handler(Looper.getMainLooper()))
            isActive = true
        }
        instance = this
    }

    private fun control(action: String) {
        val web = source.get() ?: return
        val uri = Uri.parse(web.url ?: return)
        if ("${uri.scheme}://${uri.authority}" !in videoOrigins) return
        web.evaluateJavascript("""
            if (window.impulsePlayback) {
                const media = Array.from(document.querySelectorAll("video,audio"));
                if ("$action" === "pause") {
                    window.__impulsePip?.("cancel");
                    media.forEach(m => m.pause());
                }
                else {
                    const player = document.querySelector("video.html5-main-video") || media[0];
                    if (player && window.__impulseResume) window.__impulseResume(player);
                    else player?.play().catch(() => {});
                }
            }
        """.trimIndent(), null)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            "pause" -> control("pause")
            "play" -> control("play")
        }
        update(source.get()?.active == true)
        if (source.get() == null) stopSelf()
        return START_NOT_STICKY
    }

    internal fun update(playing: Boolean) {
        session.setPlaybackState(PlaybackState.Builder()
            .setActions(PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PAUSE or PlaybackState.ACTION_PLAY_PAUSE)
            .setState(if (playing) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED,
                PlaybackState.PLAYBACK_POSITION_UNKNOWN, if (playing) 1f else 0f).build())
        val action = if (playing) "pause" else "play"
        val button = PendingIntent.getService(this, 0, Intent(this, PlaybackService::class.java)
            .setAction(action), PendingIntent.FLAG_IMMUTABLE)
        val reopen = Intent(this, BrowserActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        val open = PendingIntent.getActivity(this, 0, reopen, PendingIntent.FLAG_IMMUTABLE)
        val notification = Notification.Builder(this, "playback")
            .setSmallIcon(android.R.drawable.ic_media_play)
            .setContentTitle("YouTube").setContentIntent(open).setOnlyAlertOnce(true)
            .addAction(Notification.Action.Builder(
                if (playing) android.R.drawable.ic_media_pause else android.R.drawable.ic_media_play,
                if (playing) "Pause" else "Play", button).build())
            .setStyle(Notification.MediaStyle().setMediaSession(session.sessionToken).setShowActionsInCompactView(0))
            .build()
        startForeground(1, notification)
    }

    override fun onDestroy() {
        instance = null
        session.release()
        super.onDestroy()
    }
}
