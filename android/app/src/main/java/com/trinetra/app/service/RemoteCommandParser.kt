package com.trinetra.app.service

import org.json.JSONObject

sealed interface RemoteControlCommand {
    data class Tap(val x: Float, val y: Float) : RemoteControlCommand
    data class Swipe(
        val startX: Float,
        val startY: Float,
        val endX: Float,
        val endY: Float,
        val durationMs: Long,
    ) : RemoteControlCommand
    data class Scroll(val x: Float, val y: Float, val deltaY: Float) : RemoteControlCommand
    data class NavAction(val action: String) : RemoteControlCommand
    data class TextInput(val text: String) : RemoteControlCommand
    data class LaunchApp(val packageName: String) : RemoteControlCommand
}

object RemoteCommandParser {
    private val packageRegex = Regex("^[a-zA-Z0-9_]+(\\.[a-zA-Z0-9_]+)+$")
    private val allowedNav = setOf("back", "home", "recents", "notifications")

    fun parse(jsonText: String): Result<RemoteControlCommand> = runCatching {
        val obj = JSONObject(jsonText)
        when (val type = obj.optString("type", "")) {
            "tap" -> {
                val x = obj.getDouble("x").toFloat().coerceIn(0f, 1f)
                val y = obj.getDouble("y").toFloat().coerceIn(0f, 1f)
                RemoteControlCommand.Tap(x, y)
            }
            "swipe" -> {
                val sx = obj.getDouble("startX").toFloat().coerceIn(0f, 1f)
                val sy = obj.getDouble("startY").toFloat().coerceIn(0f, 1f)
                val ex = obj.getDouble("endX").toFloat().coerceIn(0f, 1f)
                val ey = obj.getDouble("endY").toFloat().coerceIn(0f, 1f)
                val dur = obj.optLong("durationMs", 280L).coerceIn(50L, 1500L)
                RemoteControlCommand.Swipe(sx, sy, ex, ey, dur)
            }
            "scroll" -> {
                val x = obj.optDouble("x", 0.5).toFloat().coerceIn(0.05f, 0.95f)
                val y = obj.optDouble("y", 0.5).toFloat().coerceIn(0.15f, 0.85f)
                val deltaY = obj.getDouble("deltaY").toFloat().coerceIn(-0.8f, 0.8f)
                RemoteControlCommand.Scroll(x, y, deltaY)
            }
            "nav_action" -> {
                val action = obj.getString("action").trim().lowercase()
                require(action in allowedNav) { "Unsupported navigation action: $action" }
                RemoteControlCommand.NavAction(action)
            }
            "text_input" -> {
                val text = obj.getString("text").take(500)
                require(text.isNotEmpty()) { "Empty text_input" }
                RemoteControlCommand.TextInput(text)
            }
            "launch_app" -> {
                val pkg = obj.getString("packageName").trim()
                require(packageRegex.matches(pkg)) { "Invalid package name" }
                RemoteControlCommand.LaunchApp(pkg)
            }
            else -> throw IllegalArgumentException("Unsupported command type: $type")
        }
    }

    fun toScreenPoint(normX: Float, normY: Float, screenWidth: Int, screenHeight: Int): Pair<Float, Float> {
        val px = (normX.coerceIn(0f, 1f) * screenWidth).coerceIn(1f, (screenWidth - 1).coerceAtLeast(1).toFloat())
        val py = (normY.coerceIn(0f, 1f) * screenHeight).coerceIn(1f, (screenHeight - 1).coerceAtLeast(1).toFloat())
        return px to py
    }
}
