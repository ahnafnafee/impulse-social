package org.impulse.social

import android.content.Intent
import android.os.Bundle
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

    // Rust publishes the request by atomic rename. Poll only while the dashboard
    // is visible, and never accept browser configuration from external intents.
    private val watch = object : Runnable {
        override fun run() {
            if (request.isFile) {
                val session = request.readText()
                if (request.delete()) {
                    startedAt = SystemClock.elapsedRealtime()
                    startActivityForResult(
                        Intent(this@MainActivity, BrowserActivity::class.java)
                            .putExtra("session", session),
                        BROWSE
                    )
                    return
                }
            }
            handler.postDelayed(this, 150)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        Os.setenv("IMPULSE_FILES", filesDir.absolutePath, true)
        super.onCreate(savedInstanceState)
        startedAt = savedInstanceState?.getLong("startedAt") ?: 0L
    }

    override fun onResume() {
        super.onResume()
        handler.post(watch)
    }

    override fun onPause() {
        handler.removeCallbacks(watch)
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
        tmp.writeText(elapsed.coerceAtLeast(0L).toString())
        Os.rename(tmp.path, File(filesDir, "session.done").path)
        startedAt = 0L
    }

    private companion object {
        const val BROWSE = 0x494d
    }
}
