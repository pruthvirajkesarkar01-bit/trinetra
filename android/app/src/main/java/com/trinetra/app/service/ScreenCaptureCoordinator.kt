package com.trinetra.app.service

import android.content.Intent
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import org.webrtc.PeerConnection

data class CaptureDimensions(
    val width: Int,
    val height: Int,
    val densityDpi: Int,
)

data class ScreenCaptureState(
    val isCapturing: Boolean = false,
    val width: Int = 0,
    val height: Int = 0,
    val framesCaptured: Long = 0L,
    val contentVisible: Boolean = true,
    val lastStopReason: String? = null,
)

data class PendingWebRtcSession(
    val sessionId: String,
    val iceServers: List<PeerConnection.IceServer>,
)

object CaptureDimensionCalculator {
    fun computeScaledDimensions(
        rawWidth: Int,
        rawHeight: Int,
        densityDpi: Int,
        maxDimension: Int = 1280,
    ): CaptureDimensions {
        val safeW = rawWidth.coerceAtLeast(1)
        val safeH = rawHeight.coerceAtLeast(1)
        val largest = maxOf(safeW, safeH)
        if (largest <= maxDimension) {
            return CaptureDimensions(
                width = safeW and 1.inv(),
                height = safeH and 1.inv(),
                densityDpi = densityDpi.coerceAtLeast(120),
            )
        }
        val scale = maxDimension.toFloat() / largest.toFloat()
        val scaledW = ((safeW * scale).toInt() and 1.inv()).coerceAtLeast(2)
        val scaledH = ((safeH * scale).toInt() and 1.inv()).coerceAtLeast(2)
        return CaptureDimensions(
            width = scaledW,
            height = scaledH,
            densityDpi = densityDpi.coerceAtLeast(120),
        )
    }
}

object ScreenCaptureCoordinator {
    private val _state = MutableStateFlow(ScreenCaptureState())
    val state: StateFlow<ScreenCaptureState> = _state.asStateFlow()

    private val _signalingConnected = MutableStateFlow(false)
    val signalingConnected: StateFlow<Boolean> = _signalingConnected.asStateFlow()

    private val _incomingSessionRequest = MutableStateFlow<PendingWebRtcSession?>(null)
    val incomingSessionRequest: StateFlow<PendingWebRtcSession?> = _incomingSessionRequest.asStateFlow()

    private val _lastControlJson = MutableStateFlow<String?>(null)
    val lastControlJson: StateFlow<String?> = _lastControlJson.asStateFlow()

    @Volatile
    private var pendingResultCode: Int? = null

    @Volatile
    private var pendingConsentData: Intent? = null

    @Volatile
    var activeSessionForCapture: PendingWebRtcSession? = null

    fun stageConsentResult(resultCode: Int, data: Intent) {
        pendingResultCode = resultCode
        pendingConsentData = data
    }

    fun consumeConsentResult(): Pair<Int, Intent>? {
        val code = pendingResultCode ?: return null
        val data = pendingConsentData ?: return null
        pendingResultCode = null
        pendingConsentData = null
        return code to data
    }

    fun setSignalingConnected(connected: Boolean) {
        _signalingConnected.value = connected
    }

    fun setIncomingSessionRequest(session: PendingWebRtcSession?) {
        _incomingSessionRequest.value = session
    }

    fun publishControlCommand(jsonText: String) {
        _lastControlJson.value = jsonText
    }

    fun updateActive(width: Int, height: Int, contentVisible: Boolean = true) {
        _state.value = _state.value.copy(
            isCapturing = true,
            width = width,
            height = height,
            contentVisible = contentVisible,
            lastStopReason = null,
        )
    }

    fun incrementFrameCount() {
        _state.value = _state.value.copy(framesCaptured = _state.value.framesCaptured + 1)
    }

    fun markStopped(reason: String) {
        pendingResultCode = null
        pendingConsentData = null
        activeSessionForCapture = null
        _state.value = ScreenCaptureState(
            isCapturing = false,
            lastStopReason = reason,
        )
    }
}
