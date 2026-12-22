package org.impulse.social

import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith

/** The Rust dashboard must load its native library and reach a resumed state. */
@RunWith(AndroidJUnit4::class)
class MainActivityE2ETest {
    @Test fun mainActivityStartsRuneDashboard() {
        ActivityScenario.launch(MainActivity::class.java).use { scenario ->
            Thread.sleep(15_000)
            assertEquals("RESUMED", scenario.getState().name)
        }
    }
}
