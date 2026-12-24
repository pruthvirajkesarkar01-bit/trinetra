package com.trinetra.app.service

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Path
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.DisplayMetrics
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.LinearLayout
import android.widget.TextView
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

class TrinetraAccessibilityService : AccessibilityService() {

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val mainHandler = Handler(Looper.getMainLooper())
    private var overlayView: View? = null

    override fun onServiceConnected() {
        super.onServiceConnected()
        instance = this

        serviceScope.launch {
            ScreenCaptureCoordinator.state.collect { captureState ->
                if (captureState.isCapturing) {
                    showActiveControlOverlay()
                } else {
                    removeActiveControlOverlay()
                }
            }
        }
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        // Deliberately unused: TRINETRA never passively scrapes UI content or keystrokes.
    }

    override fun onInterrupt() {
        removeActiveControlOverlay()
    }

    override fun onDestroy() {
        if (instance === this) instance = null
        removeActiveControlOverlay()
        serviceScope.cancel()
        super.onDestroy()
    }

    fun executeAuthorizedCommand(jsonText: String) {
        if (!ScreenCaptureCoordinator.state.value.isCapturing) {
            return
        }

        val command = RemoteCommandParser.parse(jsonText).getOrNull() ?: return
        mainHandler.post {
            if (!ScreenCaptureCoordinator.state.value.isCapturing) return@post
            when (command) {
                is RemoteControlCommand.Tap -> performTap(command.x, command.y)
                is RemoteControlCommand.Swipe -> performSwipe(
                    command.startX,
                    command.startY,
                    command.endX,
                    command.endY,
                    command.durationMs
                )
                is RemoteControlCommand.Scroll -> {
                    val endY = (command.y - command.deltaY).coerceIn(0.05f, 0.95f)
                    performSwipe(command.x, command.y, command.x, endY, 300L)
                }
                is RemoteControlCommand.NavAction -> performNav(command.action)
                is RemoteControlCommand.TextInput -> performTextInput(command.text)
                is RemoteControlCommand.LaunchApp -> performLaunchApp(command.packageName)
            }
        }
    }

    private fun performTap(normX: Float, normY: Float) {
        val (w, h) = readDisplaySize()
        val (px, py) = RemoteCommandParser.toScreenPoint(normX, normY, w, h)
        val path = Path().apply { moveTo(px, py) }
        val stroke = GestureDescription.StrokeDescription(path, 0L, 45L)
        dispatchGesture(GestureDescription.Builder().addStroke(stroke).build(), null, null)
    }

    private fun performSwipe(
        sx: Float,
        sy: Float,
        ex: Float,
        ey: Float,
        durationMs: Long,
    ) {
        val (w, h) = readDisplaySize()
        val (px1, py1) = RemoteCommandParser.toScreenPoint(sx, sy, w, h)
        val (px2, py2) = RemoteCommandParser.toScreenPoint(ex, ey, w, h)
        val path = Path().apply {
            moveTo(px1, py1)
            lineTo(px2, py2)
        }
        val stroke = GestureDescription.StrokeDescription(path, 0L, durationMs)
        dispatchGesture(GestureDescription.Builder().addStroke(stroke).build(), null, null)
    }

    private fun performNav(action: String) {
        val globalId = when (action) {
            "back" -> GLOBAL_ACTION_BACK
            "home" -> GLOBAL_ACTION_HOME
            "recents" -> GLOBAL_ACTION_RECENTS
            "notifications" -> GLOBAL_ACTION_NOTIFICATIONS
            else -> return
        }
        performGlobalAction(globalId)
    }

    private fun performTextInput(text: String) {
        val root = rootInActiveWindow ?: return
        val focused = root.findFocus(AccessibilityNodeInfo.FOCUS_INPUT) ?: return
        try {
            // Mandatory security rule: never inspect or inject into password fields
            if (focused.isPassword || !focused.isEditable) return
            val args = Bundle().apply {
                putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, text)
            }
            focused.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)
        } finally {
            @Suppress("DEPRECATION")
            focused.recycle()
        }
    }

    private fun performLaunchApp(packageName: String) {
        val launchIntent = packageManager.getLaunchIntentForPackage(packageName) ?: return
        launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        runCatching { startActivity(launchIntent) }
    }

    private fun readDisplaySize(): Pair<Int, Int> {
        val wm = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val b = wm.currentWindowMetrics.bounds
            b.width().coerceAtLeast(1) to b.height().coerceAtLeast(1)
        } else {
            val dm = DisplayMetrics()
            @Suppress("DEPRECATION")
            wm.defaultDisplay.getRealMetrics(dm)
            dm.widthPixels.coerceAtLeast(1) to dm.heightPixels.coerceAtLeast(1)
        }
    }

    private fun showActiveControlOverlay() {
        if (overlayView != null) return
        val wm = getSystemService(Context.WINDOW_SERVICE) as WindowManager

        val container = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(24, 14, 24, 14)
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#E60A1324"))
                setStroke(2, Color.parseColor("#3B82F6"))
                cornerRadius = 48f
            }
        }

        val label = TextView(this).apply {
            text = "TRINETRA Control Active"
            setTextColor(Color.WHITE)
            textSize = 12f
            setPadding(0, 0, 20, 0)
        }

        val stopButton = TextView(this).apply {
            text = "STOP"
            setTextColor(Color.WHITE)
            textSize = 11f
            setPadding(22, 10, 22, 10)
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#E11D48"))
                cornerRadius = 32f
            }
            setOnClickListener {
                WebRtcSessionBridge.notifyEmergencyStop()
                ScreenCaptureService.stopCaptureService(applicationContext)
            }
        }

        container.addView(label)
        container.addView(stopButton)

        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
            y = 48
        }

        runCatching {
            wm.addView(container, params)
            overlayView = container
        }
    }

    private fun removeActiveControlOverlay() {
        val view = overlayView ?: return
        overlayView = null
        val wm = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        runCatching { wm.removeViewImmediate(view) }
    }

    companion object {
        @Volatile
        private var instance: TrinetraAccessibilityService? = null

        fun dispatchFromDataChannel(jsonText: String) {
            instance?.executeAuthorizedCommand(jsonText)
        }
    }
}
