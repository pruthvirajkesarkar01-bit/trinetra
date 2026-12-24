package com.trinetra.app.data

enum class ConnectionState(val label: String) {
    UNPAIRED("Not Paired"),
    PAIRED_IDLE("Paired · Ready"),
    SHARING("Screen Sharing Active"),
    DISCONNECTED("Disconnected"),
}

data class DeviceTelemetry(
    val deviceName: String,
    val manufacturer: String,
    val model: String,
    val androidVersion: String,
    val sdkInt: Int,
    val batteryPercent: Int?,
    val isCharging: Boolean,
    val networkStatus: String,
    val accessibilityEnabled: Boolean,
    val ignoringBatteryOptimizations: Boolean,
)

object TelemetryFormatter {
    fun formatManufacturer(raw: String): String {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) return "Android"
        return trimmed.replaceFirstChar { ch ->
            if (ch.isLowerCase()) ch.titlecase() else ch.toString()
        }
    }

    fun calculateBatteryPercent(level: Int, scale: Int): Int? {
        if (level < 0 || scale <= 0) return null
        return ((level * 100f) / scale).toInt().coerceIn(0, 100)
    }

    fun isServiceEnabledInList(enabledServices: String?, packageName: String): Boolean {
        if (enabledServices.isNullOrBlank()) return false
        return enabledServices
            .split(':')
            .any { entry -> entry.startsWith("$packageName/") }
    }
}
