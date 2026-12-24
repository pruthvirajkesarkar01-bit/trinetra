package com.trinetra.app.ui

import android.app.Application
import android.content.Intent
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.trinetra.app.data.ConnectionState
import com.trinetra.app.data.DeviceInfoProvider
import com.trinetra.app.data.DeviceTelemetry
import com.trinetra.app.data.PairingInspectResult
import com.trinetra.app.data.PairingPayload
import com.trinetra.app.data.PairingPayloadParser
import com.trinetra.app.data.SecureTokenStore
import com.trinetra.app.data.TrinetraApiClient
import com.trinetra.app.service.ConnectionService
import com.trinetra.app.service.PendingWebRtcSession
import com.trinetra.app.service.ScreenCaptureCoordinator
import com.trinetra.app.service.ScreenCaptureService
import com.trinetra.app.service.ScreenCaptureState
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class PendingApprovalUi(
    val payload: PairingPayload,
    val inspect: PairingInspectResult,
)

data class TrinetraUiState(
    val telemetry: DeviceTelemetry,
    val captureState: ScreenCaptureState = ScreenCaptureState(),
    val signalingConnected: Boolean = false,
    val incomingSession: PendingWebRtcSession? = null,
    val connectionState: ConnectionState = ConnectionState.UNPAIRED,
    val pairedOwnerEmail: String? = null,
    val pairedDeviceId: String? = null,
    val serverBaseUrl: String = "",
    val statusBanner: String? = null,
    val pairingError: String? = null,
    val pairingBusy: Boolean = false,
    val pendingApproval: PendingApprovalUi? = null,
)

class TrinetraViewModel(application: Application) : AndroidViewModel(application) {
    private val appContext = application.applicationContext
    private val infoProvider = DeviceInfoProvider(appContext)
    private val tokenStore = SecureTokenStore(appContext)
    private val apiClient = TrinetraApiClient()

    private val _uiState = MutableStateFlow(loadInitialState())
    val uiState: StateFlow<TrinetraUiState> = _uiState.asStateFlow()

    init {
        if (tokenStore.loadPairing() != null) {
            ConnectionService.connect(appContext)
        }

        viewModelScope.launch {
            combine(
                ScreenCaptureCoordinator.state,
                ScreenCaptureCoordinator.signalingConnected,
                ScreenCaptureCoordinator.incomingSessionRequest,
            ) { capture, sigConnected, incoming ->
                Triple(capture, sigConnected, incoming)
            }.collect { (capture, sigConnected, incoming) ->
                _uiState.update { current ->
                    val hasPairing = tokenStore.loadPairing() != null
                    val nextConn = when {
                        capture.isCapturing -> ConnectionState.SHARING
                        hasPairing && sigConnected -> ConnectionState.PAIRED_IDLE
                        hasPairing -> ConnectionState.DISCONNECTED
                        else -> ConnectionState.UNPAIRED
                    }
                    val banner = when {
                        capture.isCapturing && capture.audioEnabled ->
                            "Sharing live screen + microphone audio (${capture.width}x${capture.height})."
                        capture.isCapturing ->
                            "Sharing live screen (${capture.width}x${capture.height})."
                        capture.lastStopReason != null -> capture.lastStopReason
                        else -> current.statusBanner
                    }
                    current.copy(
                        captureState = capture,
                        signalingConnected = sigConnected,
                        incomingSession = incoming,
                        connectionState = nextConn,
                        statusBanner = banner
                    )
                }
            }
        }
    }

    private fun loadInitialState(): TrinetraUiState {
        val stored = tokenStore.loadPairing()
        val capture = ScreenCaptureCoordinator.state.value
        val conn = when {
            capture.isCapturing -> ConnectionState.SHARING
            stored != null -> ConnectionState.PAIRED_IDLE
            else -> ConnectionState.UNPAIRED
        }
        return TrinetraUiState(
            telemetry = infoProvider.collectTelemetry(),
            captureState = capture,
            signalingConnected = ScreenCaptureCoordinator.signalingConnected.value,
            incomingSession = ScreenCaptureCoordinator.incomingSessionRequest.value,
            connectionState = conn,
            pairedOwnerEmail = stored?.ownerEmail,
            pairedDeviceId = stored?.deviceId,
            serverBaseUrl = tokenStore.getServerBaseUrl(),
        )
    }

    fun refreshTelemetry() {
        _uiState.update { it.copy(telemetry = infoProvider.collectTelemetry()) }
    }

    fun updateServerBaseUrl(url: String) {
        tokenStore.setServerBaseUrl(url)
        _uiState.update { it.copy(serverBaseUrl = tokenStore.getServerBaseUrl()) }
    }

    @Volatile
    private var lastAutoScanRaw: String = ""

    @Volatile
    private var lastAutoScanAtMs: Long = 0L

    fun inspectQrPayload(rawQr: String, isManual: Boolean = false) {
        val current = _uiState.value
        if (current.pairingBusy || current.pendingApproval != null) return
        if (!isManual && current.pairingError != null) return

        val now = System.currentTimeMillis()
        if (!isManual) {
            synchronized(this) {
                if (rawQr == lastAutoScanRaw && now - lastAutoScanAtMs < 3500L) {
                    return
                }
                lastAutoScanRaw = rawQr
                lastAutoScanAtMs = now
            }
        }

        val parsed = PairingPayloadParser.parse(rawQr)
        val payload = parsed.getOrElse { err ->
            _uiState.update { it.copy(pairingError = err.message ?: "Invalid TRINETRA QR code") }
            return
        }

        if (payload.isExpired()) {
            _uiState.update { it.copy(pairingError = "This QR pairing code has expired.") }
            return
        }

        _uiState.update { it.copy(pairingBusy = true, pairingError = null) }
        viewModelScope.launch {
            val res = apiClient.inspectPairing(_uiState.value.serverBaseUrl, payload)
            res.onSuccess { inspect ->
                _uiState.update {
                    it.copy(
                        pairingBusy = false,
                        pendingApproval = PendingApprovalUi(payload, inspect)
                    )
                }
            }.onFailure { err ->
                _uiState.update {
                    it.copy(
                        pairingBusy = false,
                        pairingError = err.message ?: "Could not verify pairing request"
                    )
                }
            }
        }
    }

    fun approvePendingPairing(onSuccess: () -> Unit) {
        val pending = _uiState.value.pendingApproval ?: return
        _uiState.update { it.copy(pairingBusy = true, pairingError = null) }

        viewModelScope.launch {
            val telemetry = infoProvider.collectTelemetry()
            val res = apiClient.approvePairing(
                baseUrl = _uiState.value.serverBaseUrl,
                payload = pending.payload,
                telemetry = telemetry,
            )
            res.onSuccess { approved ->
                tokenStore.savePairing(
                    deviceId = approved.deviceId,
                    deviceToken = approved.deviceToken,
                    ownerEmail = approved.ownerEmail,
                )
                ConnectionService.connect(appContext)
                _uiState.update {
                    it.copy(
                        pairingBusy = false,
                        pendingApproval = null,
                        connectionState = ConnectionState.PAIRED_IDLE,
                        pairedOwnerEmail = approved.ownerEmail,
                        pairedDeviceId = approved.deviceId,
                        statusBanner = "Paired securely with ${approved.ownerEmail}."
                    )
                }
                onSuccess()
            }.onFailure { err ->
                _uiState.update {
                    it.copy(
                        pairingBusy = false,
                        pairingError = err.message ?: "Pairing approval failed"
                    )
                }
            }
        }
    }

    fun rejectPendingPairing() {
        val pending = _uiState.value.pendingApproval ?: return
        _uiState.update { it.copy(pendingApproval = null, pairingError = null) }
        viewModelScope.launch {
            apiClient.rejectPairing(_uiState.value.serverBaseUrl, pending.payload)
        }
    }

    fun clearPairingError() {
        _uiState.update { it.copy(pairingError = null) }
    }

    fun declineIncomingSession(sessionId: String) {
        ScreenCaptureCoordinator.activeSessionForCapture = null
        ScreenCaptureCoordinator.setIncomingSessionRequest(null)
        ConnectionService.declineSession(appContext, sessionId)
    }

    fun onMediaProjectionConsentResult(
        resultCode: Int,
        data: Intent?,
        shareAudio: Boolean = false,
    ) {
        val incoming = _uiState.value.incomingSession
        if (resultCode != android.app.Activity.RESULT_OK || data == null) {
            if (incoming != null) {
                declineIncomingSession(incoming.sessionId)
            }
            _uiState.update {
                it.copy(statusBanner = "Screen-sharing permission was declined by user.")
            }
            return
        }
        ScreenCaptureCoordinator.setIncomingSessionRequest(null)
        ScreenCaptureCoordinator.stageConsentResult(resultCode, data, shareAudio)
        ScreenCaptureService.startCaptureService(appContext)
    }

    fun onStopScreenSharing() {
        ScreenCaptureService.stopCaptureService(appContext)
    }

    fun onResetPairing() {
        if (_uiState.value.captureState.isCapturing) {
            ScreenCaptureService.stopCaptureService(appContext)
        }
        ConnectionService.disconnect(appContext)
        tokenStore.clearPairing()
        _uiState.update {
            it.copy(
                connectionState = ConnectionState.UNPAIRED,
                pairedOwnerEmail = null,
                pairedDeviceId = null,
                statusBanner = "Local pairing credentials cleared."
            )
        }
    }
}
