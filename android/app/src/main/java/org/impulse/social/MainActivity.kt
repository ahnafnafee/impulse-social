package org.impulse.social

import android.content.Intent
import android.os.Bundle
import android.os.Build
import android.os.FileObserver
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.system.Os
import dev.rune.RuneActivity
import java.io.File

class MainActivity : RuneActivity() {
    private val handler = Handler(Looper.getMainLooper())
    private var startedAt = 0L
    private val request by lazy { File(filesDir, "session.json") }
    private val updates by lazy { AppUpdates(this) }
    private val checkUpdates by lazy { File(filesDir, "check-updates") }

    // Rust publishes a complete request by atomic rename into private storage.
    private var watching = false
    private val launch = Runnable {
        if (watching && checkUpdates.delete()) updates.checkForUpdates(true)
        if (watching && request.isFile) {
            val session = request.readText()
            if (request.delete()) {
                startedAt = SystemClock.elapsedRealtime()
                startActivityForResult(
                    Intent(this, BrowserActivity::class.java).putExtra("session", session),
                    BROWSE
                )
            }
        }
    }
    @Suppress("DEPRECATION") // The File constructor requires API 29.
    private val watch by lazy {
        object : FileObserver(filesDir.absolutePath, FileObserver.MOVED_TO) {
            override fun onEvent(event: Int, path: String?) {
                if (path == request.name || path == checkUpdates.name) handler.post(launch)
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        Os.setenv("IMPULSE_FILES", filesDir.absolutePath, true)
        if (Build.VERSION.SDK_INT >= 31) {
            // Same role order as Palette in theme.rs. Resolve both system tone sets
            // so changes to night mode don't require a browser or activity restart.
            fun tones(vararg ids: Int) = ids.map { getColor(it) and 0xffffff }
            val light = tones(android.R.color.system_neutral1_50, android.R.color.system_neutral1_0,
                android.R.color.system_neutral2_100, android.R.color.system_accent1_100,
                android.R.color.system_neutral1_900, android.R.color.system_neutral2_700,
                android.R.color.system_accent1_700, android.R.color.system_accent1_0)
            val dark = tones(android.R.color.system_neutral1_1000, android.R.color.system_neutral1_900,
                android.R.color.system_neutral2_800, android.R.color.system_accent1_800,
                android.R.color.system_neutral1_50, android.R.color.system_neutral2_200,
                android.R.color.system_accent1_200, android.R.color.system_accent1_900)
            Os.setenv("IMPULSE_COLORS", "[$light,$dark]", true)
        }
        super.onCreate(savedInstanceState)
        startedAt = savedInstanceState?.getLong("startedAt") ?: 0L
        window.decorView.post { BrowserRuntime.warm(applicationContext) }
    }

    override fun onResume() {
        super.onResume()
        watching = true
        watch.startWatching()
        handler.post(launch) // Also consume requests published while paused.
        updates.resume()
    }

    override fun onPause() {
        updates.pause()
        watching = false
        watch.stopWatching()
        handler.removeCallbacks(launch)
        super.onPause()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        outState.putLong("startedAt", startedAt)
        super.onSaveInstanceState(outState)
    }

    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode != BROWSE) {
            super.onActivityResult(requestCode, resultCode, data)
            return
        }
        val fallback = if (startedAt == 0L) 0L else (SystemClock.elapsedRealtime() - startedAt) / 1000
        val elapsed = data?.getLongExtra("elapsed", fallback) ?: fallback
        val tmp = File(filesDir, "session.done.tmp")
        val result = org.json.JSONObject().put("elapsed", elapsed.coerceAtLeast(0L))
        if (data?.hasExtra("ads") == true) result.put("ads", data.getBooleanExtra("ads", false))
        if (data?.hasExtra("reader") == true) result.put("reader", data.getBooleanExtra("reader", false))
        if (data?.hasExtra("short") == true) result.put("short", data.getBooleanExtra("short", false))
        tmp.writeText(result.toString())
        Os.rename(tmp.path, File(filesDir, "session.done").path)
        startedAt = 0L
    }

    private companion object {
        const val BROWSE = 0x494d
    }
}
