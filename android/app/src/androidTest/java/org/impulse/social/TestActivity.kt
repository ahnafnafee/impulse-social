package org.impulse.social

import android.app.Activity
import android.os.Bundle

/** Blank host activity for WebView fingerprint tests. */
class TestActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(android.R.layout.activity_list_item)
    }
}
