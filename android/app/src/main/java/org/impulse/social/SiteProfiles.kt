package org.impulse.social

import android.content.SharedPreferences
import androidx.webkit.ProfileStore

/** Existing installs have only a selected number and a count for each site.
 * Keep the count as a high-water mark so a deleted store is never reused. */
internal class SiteProfiles(private val prefs: SharedPreferences, private val site: Site) {
    private val key = site.name
    private val count get() = prefs.getInt("$key.count", 1)
    val selected get() = prefs.getInt(key, 1)
    val next get() = count + 1
    val ids get() = (1..count).filterNot { prefs.getBoolean("$key.removed.$it", false) }

    fun name(id: Int) = prefs.getString("$key.name.$id", null) ?: "Profile $id"

    fun select(id: Int) {
        require(id in ids)
        prefs.edit().putInt(key, id).apply()
    }

    fun save(id: Int, name: String) {
        require(id == next || id in ids)
        val edit = prefs.edit().putString("$key.name.$id", name)
        if (id == next) edit.putInt("$key.count", id).putInt(key, id)
        edit.apply()
    }

    fun remove(id: Int) {
        val remaining = ids - id
        require(remaining.isNotEmpty() && id in ids)
        val pending = prefs.getStringSet(PENDING, emptySet()).orEmpty() + site.profileName(id)
        val edit = prefs.edit().remove("$key.name.$id").putBoolean("$key.removed.$id", true)
            .putStringSet(PENDING, pending)
        if (selected == id) edit.putInt(key, remaining.first())
        edit.apply()
    }

    // WebView may refuse deletion while a profile is loaded in this process.
    // Retry before loading any profile on subsequent launches, including other sites.
    fun purgeRemoved() {
        val pending = prefs.getStringSet(PENDING, emptySet()).orEmpty()
        if (pending.isEmpty()) return
        val store = ProfileStore.getInstance()
        val remaining = pending.filterTo(mutableSetOf()) { name ->
            try {
                !store.deleteProfile(name) && name in store.allProfileNames
            } catch (_: IllegalStateException) {
                true
            }
        }
        if (remaining != pending) prefs.edit().putStringSet(PENDING, remaining).apply()
    }

    private companion object {
        const val PENDING = "pendingDeletes"
    }
}
