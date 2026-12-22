package org.impulse.social

import android.app.Activity
import android.app.Dialog
import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.view.Gravity
import android.view.Window
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.core.content.FileProvider
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.appupdate.AppUpdateOptions
import com.google.android.play.core.install.model.AppUpdateType
import com.google.android.play.core.install.model.UpdateAvailability
import org.json.JSONObject
import java.io.File
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.Executors
import javax.net.ssl.HttpsURLConnection

private const val RELEASES = "https://github.com/ahnafnafee/impulse-social/releases"
private const val CERTIFICATE = "bf190023294031f406fc824582ae532e58e1019d81bc226a1010a1f13da7390e"
private val downloads = Executors.newSingleThreadExecutor()

internal data class Release(val version: String, val code: Int, val hash: String) {
    init {
        require(version.matches(Regex("[0-9]+\\.[0-9]+\\.[0-9]+")) && code > 0)
        require(hash.matches(Regex("[0-9a-f]{64}")))
    }
    val url get() = "$RELEASES/download/v$version/impulse-social-android-universal.apk"

    fun accepts(id: String, name: String?, number: Long, digest: String, signer: String?) =
        id == "org.impulse.social" && name == version && number == code.toLong() &&
            digest == hash && signer == CERTIFICATE
}

@Suppress("DEPRECATION")
internal class AppUpdates(private val activity: Activity) {
    private val pm = activity.packageManager
    private val prefs = activity.getSharedPreferences("updates", Activity.MODE_PRIVATE)
    private val play by lazy { AppUpdateManagerFactory.create(activity.applicationContext) }
    private val fromPlay by lazy {
        val id = activity.packageName
        (if (Build.VERSION.SDK_INT >= 30) pm.getInstallSourceInfo(id).installingPackageName
        else pm.getInstallerPackageName(id)) == "com.android.vending"
    }
    private var busy = false
    private var pending: File? = null
    private var awaitingPermission: File? = null
    private var foreground = false
    private var deferred: Release? = null
    private var prompt: Dialog? = null
    private val visible get() = !activity.isFinishing && !activity.isDestroyed && !activity.isChangingConfigurations

    fun pause() {
        foreground = false
    }

    fun resume() {
        foreground = true
        awaitingPermission?.let {
            awaitingPermission = null
            if (pm.canRequestPackageInstalls() && it.isFile) install(it)
            else toast("Installation cancelled.")
            return
        }
        pending?.let {
            pending = null
            if (it.isFile) install(it)
            return
        }
        deferred?.let {
            deferred = null
            offer(it)
            return
        }
        if (fromPlay || !BuildConfig.DEBUG) checkForUpdates(false)
    }

    fun checkForUpdates(manual: Boolean) {
        if (busy) {
            if (manual) toast("An update check is in progress.")
            return
        }
        val now = System.currentTimeMillis()
        val due = manual || now - prefs.getLong("checked", 0) !in 0L until 6 * 3600_000L
        if (fromPlay) {
            busy = true
            play.appUpdateInfo.addOnSuccessListener { info ->
                busy = false
                if (!visible || !foreground) return@addOnSuccessListener
                val status = info.updateAvailability()
                val interrupted = status == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS
                if (!interrupted && !due) return@addOnSuccessListener
                prefs.edit().putLong("checked", now).apply()
                if (interrupted || (status == UpdateAvailability.UPDATE_AVAILABLE &&
                    info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE))) {
                    val options = AppUpdateOptions.newBuilder(AppUpdateType.IMMEDIATE).build()
                    play.startUpdateFlow(info, activity, options).addOnFailureListener {
                        if (visible) toast("Google Play could not start the update.")
                    }
                } else if (manual) {
                    toast("No immediate update is available from Google Play.")
                }
            }.addOnFailureListener {
                busy = false
                if (manual && visible) toast("Could not reach Google Play. Try again later.")
            }
            return
        }
        if (!due) return
        busy = true
        if (manual) toast("Checking GitHub Releases…")
        downloads.execute {
            val release = runCatching {
                val json = JSONObject(read("$RELEASES/latest/download/update.json") { stream ->
                    val data = ByteArray(4096)
                    var length = 0
                    while (length < data.size) {
                        val n = stream.read(data, length, data.size - length)
                        if (n < 0) break
                        length += n
                    }
                    require(length < data.size)
                    String(data, 0, length, Charsets.UTF_8)
                })
                Release(json.getString("version"), json.getInt("code"), json.getString("sha256"))
            }.getOrNull()
            activity.runOnUiThread {
                busy = false
                if (!visible) return@runOnUiThread
                if (release != null) prefs.edit().putLong("checked", now).apply()
                when {
                    release == null -> if (manual) toast("Could not check GitHub Releases. Try again later.")
                    BuildConfig.DEBUG -> toast("Latest signed release: v" + release.version + ". This debug install uses a different key.")
                    release.code > BuildConfig.VERSION_CODE -> if (foreground) offer(release) else deferred = release
                    manual -> toast("Impulse " + BuildConfig.VERSION_NAME + " is up to date.")
                }
            }
        }
    }

    private fun offer(release: Release) {
        if (prompt?.isShowing == true) return
        val dialog = Dialog(activity)
        prompt = dialog
        dialog.requestWindowFeature(Window.FEATURE_NO_TITLE)
        val dark = activity.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK ==
            Configuration.UI_MODE_NIGHT_YES
        val ink = Color.parseColor(if (dark) "#E0F4EC" else "#153930")
        val paper = Color.parseColor(if (dark) "#152D27" else "#F2FAF5")
        fun dp(n: Int) = (n * activity.resources.displayMetrics.density).toInt()
        fun label(value: String, size: Float) = TextView(activity).apply {
            text = value
            textSize = size
            typeface = BrowserRuntime.assets(activity).font
            setTextColor(ink)
        }
        val panel = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(24), dp(24), dp(24), dp(12))
            background = GradientDrawable().apply { cornerRadius = dp(28).toFloat(); setColor(paper) }
            addView(label("Update to " + release.version, 22f))
            addView(label("Download the signed APK from GitHub? Android will ask before installing.", 16f).apply {
                setPadding(0, dp(12), 0, dp(16))
            })
            addView(label("Download update", 16f).apply {
                gravity = Gravity.CENTER
                minHeight = dp(48)
                setTextColor(paper)
                background = GradientDrawable().apply { cornerRadius = dp(26).toFloat(); setColor(ink) }
                setOnClickListener { dialog.dismiss(); download(release) }
            }, LinearLayout.LayoutParams(-1, -2))
            addView(label("Later", 16f).apply {
                gravity = Gravity.CENTER
                minHeight = dp(48)
                setOnClickListener { dialog.dismiss() }
            }, LinearLayout.LayoutParams(-1, -2))
        }
        dialog.setContentView(panel)
        dialog.window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
        dialog.show()
        dialog.window?.setLayout(minOf(dp(380), activity.resources.displayMetrics.widthPixels - dp(40)), -2)
    }

    private fun <T> read(url: String, use: (java.io.InputStream) -> T): T {
        val connection = URL(url).openConnection() as HttpsURLConnection
        return try {
            connection.connectTimeout = 12_000
            connection.readTimeout = 30_000
            connection.useCaches = false
            // Honest API client identity, not a browser masquerade.
            connection.setRequestProperty("User-Agent", BrowserFingerprint.apiUserAgent())
            connection.setRequestProperty("Accept", "application/json, application/octet-stream")
            connection.setRequestProperty("Accept-Language", BrowserFingerprint.ACCEPT_LANGUAGE)
            check(connection.responseCode == 200)
            connection.inputStream.use(use)
        } finally {
            connection.disconnect()
        }
    }

    private fun ByteArray.hex() = joinToString("") { "%02x".format(it) }

    private fun download(release: Release) {
        busy = true
        toast("Downloading Impulse " + release.version + "…")
        downloads.execute {
            val file = File(activity.cacheDir, "updates/impulse.apk")
            val valid = runCatching {
                file.parentFile!!.mkdirs()
                val digest = MessageDigest.getInstance("SHA-256")
                read(release.url) { input ->
                    file.outputStream().use { output ->
                        val buffer = ByteArray(65536)
                        var total = 0L
                        while (true) {
                            val count = input.read(buffer)
                            if (count < 0) break
                            total += count
                            check(total <= 200_000_000L)
                            digest.update(buffer, 0, count)
                            output.write(buffer, 0, count)
                        }
                    }
                }
                val flags = if (Build.VERSION.SDK_INT >= 28) PackageManager.GET_SIGNING_CERTIFICATES
                    else PackageManager.GET_SIGNATURES
                fun signer(info: PackageInfo): String? {
                    val signatures = if (Build.VERSION.SDK_INT >= 28) info.signingInfo?.apkContentsSigners
                        else info.signatures
                    val cert = signatures?.singleOrNull() ?: return null
                    return MessageDigest.getInstance("SHA-256").digest(cert.toByteArray()).hex()
                }
                val apk = requireNotNull(pm.getPackageArchiveInfo(file.path, flags))
                val code = if (Build.VERSION.SDK_INT >= 28) apk.longVersionCode else apk.versionCode.toLong()
                check(release.code > BuildConfig.VERSION_CODE)
                check(signer(pm.getPackageInfo(activity.packageName, flags)) == CERTIFICATE)
                check(release.accepts(apk.packageName, apk.versionName, code, digest.digest().hex(), signer(apk)))
            }.isSuccess
            if (!valid) file.delete()
            activity.runOnUiThread {
                busy = false
                if (!visible) return@runOnUiThread
                if (!valid) toast("Download or signature verification failed. No update installed.")
                else if (foreground) install(file) else pending = file
            }
        }
    }

    private fun install(file: File) {
        try {
            if (!pm.canRequestPackageInstalls()) {
                activity.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + activity.packageName)))
                awaitingPermission = file
                return
            }
            val uri = FileProvider.getUriForFile(activity, activity.packageName + ".updates", file)
            activity.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
        } catch (_: Exception) {
            pending = null
            toast("Android could not open the installer.")
        }
    }

    private fun toast(message: String) = Toast.makeText(activity, message, Toast.LENGTH_LONG).show()
}
