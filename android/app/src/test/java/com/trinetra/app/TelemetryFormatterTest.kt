package com.trinetra.app

import com.trinetra.app.data.TelemetryFormatter
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class TelemetryFormatterTest {

    @Test
    fun formatManufacturerCapitalizesAndHandlesEmpty() {
        assertEquals("Google", TelemetryFormatter.formatManufacturer("google"))
        assertEquals("Samsung", TelemetryFormatter.formatManufacturer("  samsung "))
        assertEquals("Android", TelemetryFormatter.formatManufacturer(""))
    }

    @Test
    fun calculateBatteryPercentComputesAndValidatesBounds() {
        assertEquals(85, TelemetryFormatter.calculateBatteryPercent(85, 100))
        assertEquals(50, TelemetryFormatter.calculateBatteryPercent(5, 10))
        assertNull(TelemetryFormatter.calculateBatteryPercent(-1, 100))
        assertNull(TelemetryFormatter.calculateBatteryPercent(50, 0))
    }

    @Test
    fun isServiceEnabledInListDetectsExactPackage() {
        val services = "com.other.app/.Svc:com.trinetra.app/.service.TrinetraAccessibilityService"
        assertTrue(TelemetryFormatter.isServiceEnabledInList(services, "com.trinetra.app"))
        assertFalse(TelemetryFormatter.isServiceEnabledInList(services, "com.unknown.app"))
        assertFalse(TelemetryFormatter.isServiceEnabledInList(null, "com.trinetra.app"))
    }
}
