package com.trinetra.app.service

import android.Manifest
import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.graphics.PixelFormat
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.util.DisplayMetrics
import android.view.WindowManager
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.trinetra.app.MainActivity
import com.trinetra.app.webrtc.WebRtcControlListener
import com.trinetra.app.webrtc.WebRtcScreenStreamer
import org.webrtc.PeerConnection

class ScreenCaptureService : Service() {

    private var mediaProjection: MediaProjection? = null
    private var virtualDisplay: VirtualDisplay? = null
    private var imageReader: ImageReader? = null
    private var captureThread: HandlerThread? = null
    private var captureHandler: Handler? = null
    private var webRtcStreamer: WebRtcScreenStreamer? = null
    private var isStopping = false

    private val projectionCallback = object : MediaProjection.Callback() {
        override fun onStop() {
            stopCaptureAndSelf("Screen sharing stopped or permission revoked by system.")
        }

        override fun onCapturedContentResize(width: Int, height: Int) {
            if (width <= 0 || height <= 0) return
            val density = resources.displayMetrics.densityDpi
            val scaled = CaptureDimensionCalculator.computeScaledDimensions(width, height, density)
            val streamer = webRtcStreamer
            if (streamer != null) {
                streamer.updateCaptureFormat(scaled.width, scaled.height)
                val current = ScreenCaptureCoordinator.state.value
                if (current.isCapturing) {
                    ScreenCaptureCoordinator.updateActive(
                        width = scaled.width,
                        height = scaled.height,
                        contentVisible = current.contentVisible,
                        isWebRtcActive = current.isWebRtcActive,
                        audioEnabled = current.audioEnabled,
                    )
                }
            } else {
                recreateLocalCaptureSurface(scaled)
            }
        }

        override fun onCapturedContentVisibilityChanged(isVisible: Boolean) {
            val current = ScreenCaptureCoordinator.state.value
            if (current.isCapturing) {
                ScreenCaptureCoordinator.updateActive(
                    width = current.width,
                    height = current.height,
                    contentVisible = isVisible,
                    isWebRtcActive = current.isWebRtcActive,
                    audioEnabled = current.audioEnabled,
                )
            }
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                WebRtcSessionBridge.notifyEmergencyStop()
                stopCaptureAndSelf("Stopped from notification or operator control.")
                return START_NOT_STICKY
            }
            ACTION_START -> {
                val consent = ScreenCaptureCoordinator.consumeConsentResult()
                if (consent == null || consent.first != Activity.RESULT_OK) {
                    ScreenCaptureCoordinator.markStopped("Screen-capture consent was not granted.")
                    stopSelf()
                    return START_NOT_STICKY
                }
                releaseCaptureResourcesOnly()
                isStopping = false

                val hasAudioPerm = ContextCompat.checkSelfPermission(
                    this,
                    Manifest.permission.RECORD_AUDIO
                ) == PackageManager.PERMISSION_GRANTED
                val useAudio = consent.third && hasAudioPerm

                try {
                    startForegroundWithNotification(useAudio)
                    beginCapture(consent.first, consent.second, useAudio)
                } catch (t: Throwable) {
                    stopCaptureAndSelf(
                        "Screen capture error: ${t.message ?: t.javaClass.simpleName}"
                    )
                }
            }
            else -> stopSelf()
        }
        return START_NOT_STICKY
    }

    private fun startForegroundWithNotification(includeMicrophone: Boolean) {
        ensureNotificationChannel()
        val notification = buildOngoingNotification(includeMicrophone)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            var serviceType = ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && includeMicrophone) {
                serviceType = serviceType or ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
            }
            startForeground(NOTIFICATION_ID, notification, serviceType)
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    private fun releaseCaptureResourcesOnly() {
        WebRtcSessionBridge.clearStreamer()
        runCatching { webRtcStreamer?.release() }
        webRtcStreamer = null
        runCatching { mediaProjection?.unregisterCallback(projectionCallback) }
        runCatching { virtualDisplay?.release() }
        runCatching { imageReader?.close() }
        runCatching { mediaProjection?.stop() }
        runCatching { captureThread?.quitSafely() }
        virtualDisplay = null
        imageReader = null
        mediaProjection = null
        captureThread = null
        captureHandler = null
    }

    private fun beginCapture(resultCode: Int, data: Intent, includeAudio: Boolean) {
        val rawDimensions = readScreenDimensions()
        val scaled = CaptureDimensionCalculator.computeScaledDimensions(
            rawWidth = rawDimensions.width,
            rawHeight = rawDimensions.height,
            densityDpi = rawDimensions.densityDpi,
        )

        val pendingWebRtc = ScreenCaptureCoordinator.activeSessionForCapture
        if (pendingWebRtc != null) {
            startWebRtcCapture(pendingWebRtc, data, scaled, includeAudio)
            return
        }

        // Standalone local MediaProjection diagnostic capture
        val manager = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        val projection = manager.getMediaProjection(resultCode, data)
        if (projection == null) {
            stopCaptureAndSelf("Failed to initialize MediaProjection session.")
            return
        }

        val thread = HandlerThread("TrinetraCaptureThread").apply { start() }
        val handler = Handler(thread.looper)
        captureThread = thread
        captureHandler = handler

        mediaProjection = projection
        projection.registerCallback(projectionCallback, handler)
        recreateLocalCaptureSurface(scaled)
    }

    private fun startWebRtcCapture(
        session: PendingWebRtcSession,
        consentData: Intent,
        dims: CaptureDimensions,
        includeAudio: Boolean,
    ) {
        val streamer = WebRtcScreenStreamer(
            context = applicationContext,
            onLocalIceCandidate = { candidate ->
                WebRtcSessionBridge.sendLocalIce(session.sessionId, candidate)
            },
            onSdpAnswerCreated = { sdp ->
                WebRtcSessionBridge.sendSdpAnswer(session.sessionId, sdp)
            },
            onIceStateChanged = { iceState ->
                if (iceState == PeerConnection.IceConnectionState.CLOSED) {
                    stopCaptureAndSelf("WebRTC peer connection closed.")
                }
            },
            onControlListener = object : WebRtcControlListener {
                override fun onControlPayload(jsonText: String) {
                    ScreenCaptureCoordinator.publishControlCommand(jsonText)
                    TrinetraAccessibilityService.dispatchFromDataChannel(jsonText)
                }
            }
        )
        webRtcStreamer = streamer
        streamer.startSession(
            consentData = consentData,
            width = dims.width,
            height = dims.height,
            iceServers = session.iceServers,
            projectionCallback = projectionCallback,
            includeAudio = includeAudio,
        )
        WebRtcSessionBridge.bindStreamer(session.sessionId, streamer, dims.width, dims.height)
        ScreenCaptureCoordinator.updateActive(
            width = dims.width,
            height = dims.height,
            contentVisible = true,
            isWebRtcActive = true,
            audioEnabled = includeAudio,
        )
    }

    private fun recreateLocalCaptureSurface(dims: CaptureDimensions) {
        val projection = mediaProjection ?: return
        virtualDisplay?.release()
        imageReader?.close()

        val reader = ImageReader.newInstance(dims.width, dims.height, PixelFormat.RGBA_8888, 2)
        reader.setOnImageAvailableListener({ r ->
            val image = r.acquireLatestImage()
            if (image != null) {
                image.close()
                ScreenCaptureCoordinator.incrementFrameCount()
            }
        }, captureHandler)
        imageReader = reader

        virtualDisplay = projection.createVirtualDisplay(
            "TRINETRA-Screen-Capture",
            dims.width,
            dims.height,
            dims.densityDpi,
            DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
            reader.surface,
            null,
            captureHandler
        )

        ScreenCaptureCoordinator.updateActive(
            width = dims.width,
            height = dims.height,
            contentVisible = true,
            isWebRtcActive = false,
            audioEnabled = false,
        )
    }

    private fun readScreenDimensions(): CaptureDimensions {
        val wm = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        val density = resources.displayMetrics.densityDpi
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val bounds = wm.currentWindowMetrics.bounds
            CaptureDimensions(bounds.width(), bounds.height(), density)
        } else {
            val metrics = DisplayMetrics()
            @Suppress("DEPRECATION")
            wm.defaultDisplay.getRealMetrics(metrics)
            CaptureDimensions(metrics.widthPixels, metrics.heightPixels, metrics.densityDpi)
        }
    }

    private fun stopCaptureAndSelf(reason: String) {
        if (isStopping) return
        isStopping = true

        WebRtcSessionBridge.clearStreamer()
        runCatching { webRtcStreamer?.release() }
        webRtcStreamer = null

        runCatching { mediaProjection?.unregisterCallback(projectionCallback) }
        runCatching { virtualDisplay?.release() }
        runCatching { imageReader?.close() }
        runCatching { mediaProjection?.stop() }
        runCatching { captureThread?.quitSafely() }

        virtualDisplay = null
        imageReader = null
        mediaProjection = null
        captureThread = null
        captureHandler = null

        ScreenCaptureCoordinator.markStopped(reason)
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    override fun onDestroy() {
        if (!isStopping) {
            stopCaptureAndSelf("Screen sharing service destroyed.")
        }
        super.onDestroy()
    }

    private fun ensureNotificationChannel() {
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val channel = NotificationChannel(
            CHANNEL_ID,
            "TRINETRA Screen Sharing",
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = "Visible ongoing indicator whenever TRINETRA screen sharing is active."
            setShowBadge(false)
        }
        manager.createNotificationChannel(channel)
    }

    private fun buildOngoingNotification(includeMicrophone: Boolean): Notification {
        val openAppIntent = PendingIntent.getActivity(
            this,
            100,
            Intent(this, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            },
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val stopIntent = PendingIntent.getService(
            this,
            101,
            Intent(this, ScreenCaptureService::class.java).apply { action = ACTION_STOP },
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val bodyText = if (includeMicrophone) {
            "Screen and microphone voice audio are shared. Tap Stop Sharing to end immediately."
        } else {
            "Your screen is shared. Tap Stop Sharing to end immediately."
        }

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.presence_video_online)
            .setContentTitle("TRINETRA Screen Sharing Active")
            .setContentText(bodyText)
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setContentIntent(openAppIntent)
            .addAction(
                android.R.drawable.ic_media_pause,
                "Stop Sharing",
                stopIntent
            )
            .build()
    }

    companion object {
        const val CHANNEL_ID = "trinetra_screen_share"
        const val NOTIFICATION_ID = 4001
        const val ACTION_START = "com.trinetra.app.action.START_CAPTURE"
        const val ACTION_STOP = "com.trinetra.app.action.STOP_CAPTURE"

        fun startCaptureService(context: Context) {
            val intent = Intent(context, ScreenCaptureService::class.java).apply {
                action = ACTION_START
            }
            context.startForegroundService(intent)
        }

        fun stopCaptureService(context: Context) {
            val intent = Intent(context, ScreenCaptureService::class.java).apply {
                action = ACTION_STOP
            }
            context.startService(intent)
        }
    }
}
