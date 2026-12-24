package com.trinetra.app.service

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import androidx.core.app.NotificationCompat
import com.trinetra.app.MainActivity
import com.trinetra.app.data.DeviceInfoProvider
import com.trinetra.app.data.SecureTokenStore
import com.trinetra.app.network.SignalingClient
import com.trinetra.app.network.SignalingEvent
import org.webrtc.IceCandidate
import org.webrtc.PeerConnection

/**
 * Foreground service maintaining an explicit, user-visible signaling connection
 * when the device is paired and online for support.
 */
class ConnectionService : Service() {

    private lateinit var infoProvider: DeviceInfoProvider
    private lateinit var tokenStore: SecureTokenStore
    private val telemetryHandler = Handler(Looper.getMainLooper())
    private var activeSessionId: String? = null

    private val signalingClient = SignalingClient { event ->
        when (event) {
            is SignalingEvent.Connected -> {
                ScreenCaptureCoordinator.setSignalingConnected(true)
                sendTelemetryNow()
                WebRtcSessionBridge.replayConsentIfCapturing()
            }
            is SignalingEvent.Disconnected -> {
                ScreenCaptureCoordinator.setSignalingConnected(false)
            }
            is SignalingEvent.SessionRequested -> {
                activeSessionId = event.sessionId
                val pending = PendingWebRtcSession(event.sessionId, event.iceServers)
                ScreenCaptureCoordinator.setIncomingSessionRequest(pending)
                ScreenCaptureCoordinator.activeSessionForCapture = pending
            }
            is SignalingEvent.SdpOfferReceived -> {
                WebRtcSessionBridge.onOffer(event.sessionId, event.sdp)
            }
            is SignalingEvent.IceCandidateReceived -> {
                WebRtcSessionBridge.onRemoteIce(
                    event.sessionId,
                    event.candidate,
                    event.sdpMid,
                    event.sdpMLineIndex
                )
            }
            is SignalingEvent.QualityProfileChanged -> {
                WebRtcSessionBridge.onQualityChanged(event.quality)
            }
            is SignalingEvent.SessionEnded -> {
                if (activeSessionId == event.sessionId) {
                    activeSessionId = null
                    ScreenCaptureCoordinator.setIncomingSessionRequest(null)
                    ScreenCaptureService.stopCaptureService(this)
                }
            }
        }
    }

    private val telemetryRunnable = object : Runnable {
        override fun run() {
            sendTelemetryNow()
            telemetryHandler.postDelayed(this, 30_000L)
        }
    }

    override fun onCreate() {
        super.onCreate()
        infoProvider = DeviceInfoProvider(applicationContext)
        tokenStore = SecureTokenStore(applicationContext)
        WebRtcSessionBridge.attachSignaling(signalingClient)
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_DISCONNECT -> {
                stopAndDisconnect()
                return START_NOT_STICKY
            }
            ACTION_DECLINE_SESSION -> {
                val sid = intent.getStringExtra(EXTRA_SESSION_ID) ?: activeSessionId
                if (!sid.isNullOrBlank()) {
                    signalingClient.sendConsentDeclined(sid)
                }
                ScreenCaptureCoordinator.setIncomingSessionRequest(null)
                return START_STICKY
            }
            else -> {
                val stored = tokenStore.loadPairing()
                if (stored == null) {
                    stopSelf()
                    return START_NOT_STICKY
                }
                startForegroundChannel()
                signalingClient.connect(tokenStore.getServerBaseUrl(), stored.deviceToken)
                telemetryHandler.removeCallbacks(telemetryRunnable)
                telemetryHandler.postDelayed(telemetryRunnable, 30_000L)
            }
        }
        return START_STICKY
    }

    private fun sendTelemetryNow() {
        if (ScreenCaptureCoordinator.signalingConnected.value) {
            signalingClient.sendTelemetry(infoProvider.collectTelemetry())
        }
    }

    private fun stopAndDisconnect() {
        telemetryHandler.removeCallbacks(telemetryRunnable)
        activeSessionId?.let { signalingClient.sendEmergencyStop(it) }
        signalingClient.disconnect()
        ScreenCaptureCoordinator.setSignalingConnected(false)
        ScreenCaptureCoordinator.setIncomingSessionRequest(null)
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    override fun onDestroy() {
        telemetryHandler.removeCallbacks(telemetryRunnable)
        signalingClient.disconnect()
        ScreenCaptureCoordinator.setSignalingConnected(false)
        WebRtcSessionBridge.detachSignaling()
        super.onDestroy()
    }

    private fun startForegroundChannel() {
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val channel = NotificationChannel(
            CHANNEL_ID,
            "TRINETRA Device Connection",
            NotificationManager.IMPORTANCE_MIN
        ).apply {
            description = "Shows when this device is online and ready for an authorized support session."
            setShowBadge(false)
        }
        manager.createNotificationChannel(channel)

        val openIntent = PendingIntent.getActivity(
            this,
            200,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val disconnectIntent = PendingIntent.getService(
            this,
            201,
            Intent(this, ConnectionService::class.java).apply { action = ACTION_DISCONNECT },
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val notification: Notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.stat_notify_sync)
            .setContentTitle("TRINETRA Online")
            .setContentText("Connected to support signaling. Tap Disconnect to go offline.")
            .setOngoing(true)
            .setContentIntent(openIntent)
            .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Disconnect", disconnectIntent)
            .build()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    companion object {
        const val CHANNEL_ID = "trinetra_connection"
        const val NOTIFICATION_ID = 4002
        const val ACTION_CONNECT = "com.trinetra.app.action.CONNECT_SIGNALING"
        const val ACTION_DISCONNECT = "com.trinetra.app.action.DISCONNECT_SIGNALING"
        const val ACTION_DECLINE_SESSION = "com.trinetra.app.action.DECLINE_SESSION"
        const val EXTRA_SESSION_ID = "extra_session_id"

        fun connect(context: Context) {
            val intent = Intent(context, ConnectionService::class.java).apply {
                action = ACTION_CONNECT
            }
            context.startForegroundService(intent)
        }

        fun disconnect(context: Context) {
            val intent = Intent(context, ConnectionService::class.java).apply {
                action = ACTION_DISCONNECT
            }
            context.startService(intent)
        }

        fun declineSession(context: Context, sessionId: String) {
            val intent = Intent(context, ConnectionService::class.java).apply {
                action = ACTION_DECLINE_SESSION
                putExtra(EXTRA_SESSION_ID, sessionId)
            }
            context.startService(intent)
        }
    }
}

/**
 * Coordinates signaling events between ConnectionService and ScreenCaptureService/WebRtcScreenStreamer.
 */
object WebRtcSessionBridge {
    @Volatile
    private var signaling: SignalingClient? = null

    @Volatile
    private var activeSessionId: String? = null

    @Volatile
    private var activeStreamer: com.trinetra.app.webrtc.WebRtcScreenStreamer? = null

    @Volatile
    private var activeDimensions: Pair<Int, Int>? = null

    fun attachSignaling(client: SignalingClient) {
        signaling = client
    }

    fun detachSignaling() {
        signaling = null
    }

    fun bindStreamer(
        sessionId: String,
        streamer: com.trinetra.app.webrtc.WebRtcScreenStreamer,
        width: Int,
        height: Int,
    ) {
        activeSessionId = sessionId
        activeStreamer = streamer
        activeDimensions = width to height
        signaling?.sendConsentGranted(sessionId, width, height)
    }

    fun replayConsentIfCapturing() {
        val sid = activeSessionId ?: return
        val dims = activeDimensions ?: return
        if (activeStreamer != null) {
            signaling?.sendConsentGranted(sid, dims.first, dims.second)
        }
    }

    fun sendLocalIce(sessionId: String, candidate: IceCandidate) {
        signaling?.sendIceCandidate(sessionId, candidate.sdp, candidate.sdpMid, candidate.sdpMLineIndex)
    }

    fun sendSdpAnswer(sessionId: String, sdp: String) {
        signaling?.sendSdpAnswer(sessionId, sdp)
    }

    fun onOffer(sessionId: String, sdp: String) {
        if (activeSessionId == sessionId) {
            activeStreamer?.handleRemoteOffer(sdp)
        }
    }

    fun onRemoteIce(sessionId: String, candidate: String, sdpMid: String?, sdpMLineIndex: Int) {
        if (activeSessionId == sessionId) {
            activeStreamer?.addRemoteIceCandidate(candidate, sdpMid, sdpMLineIndex)
        }
    }

    fun onQualityChanged(quality: String) {
        activeStreamer?.applyQualityProfile(quality)
    }

    fun notifyEmergencyStop() {
        val sid = activeSessionId ?: return
        signaling?.sendEmergencyStop(sid)
    }

    fun clearStreamer() {
        activeSessionId = null
        activeStreamer = null
        activeDimensions = null
    }
}
