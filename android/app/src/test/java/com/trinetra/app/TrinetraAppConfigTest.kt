package com.trinetra.app

import org.junit.Assert.assertEquals
import org.junit.Test

class TrinetraAppConfigTest {
    @Test
    fun appPackageAndVersionAreValid() {
        assertEquals("com.trinetra.app", BuildConfig.APPLICATION_ID)
        assertEquals("0.1.1", BuildConfig.VERSION_NAME)
    }
}
