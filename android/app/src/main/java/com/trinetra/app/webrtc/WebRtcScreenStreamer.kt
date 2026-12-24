package com.trinetra.app.webrtc

import android.content.Context
import android.content.Intent
import android.media.projection.MediaProjection
import org.webrtc.DataChannel
import org.webrtc.DefaultVideoDecoderFactory
import org.webrtc.DefaultVideoEncoderFactory
import org.webrtc.EglBase
import org.webrtc.IceCandidate
import org.webrtc.MediaConstraints
import org.webrtc.MediaStream
import org.webrtc.PeerConnection
import org.webrtc.PeerConnectionFactory
import org.webrtc.RtpSender
import org.webrtc.ScreenCapturerAndroid
import org.webrtc.SdpObserver
import org.webrtc.SessionDescription
import org.webrtc.SurfaceTextureHelper
import org.webrtc.VideoSource
import org.webrtc.VideoTrack
import java.nio.ByteBuffer

interface WebRtcControlListener {
    fun onControlPayload(jsonText: String)
}

class WebRtcScreenStreamer(
    private val context: Context,
    private val onLocalIceCandidate: (IceCandidate) -> Unit,
    private val onSdpAnswerCreated: (String) -> Unit,
    private val onIceStateChanged: (PeerConnection.IceConnectionState) -> Unit,
    private val onControlListener: WebRtcControlListener? = null,
) {
    private val eglBase: EglBase = EglBase.create()
    private val peerConnectionFactory: PeerConnectionFactory
    private var peerConnection: PeerConnection? = null
    private var videoCapturer: ScreenCapturerAndroid? = null
    private var surfaceTextureHelper: SurfaceTextureHelper? = null
    private var videoSource: VideoSource? = null
    private var videoTrack: VideoTrack? = null
    private var videoSender: RtpSender? = null
    private var dataChannel: DataChannel? = null

    init {
        PeerConnectionFactory.initialize(
            PeerConnectionFactory.InitializationOptions.builder(context.applicationContext)
                .setEnableInternalTracer(false)
                .createInitializationOptions()
        )
        val encoderFactory = DefaultVideoEncoderFactory(eglBase.eglBaseContext, true, true)
        val decoderFactory = DefaultVideoDecoderFactory(eglBase.eglBaseContext)
        peerConnectionFactory = PeerConnectionFactory.builder()
            .setVideoEncoderFactory(encoderFactory)
            .setVideoDecoderFactory(decoderFactory)
            .createPeerConnectionFactory()
    }

    fun startSession(
        consentData: Intent,
        width: Int,
        height: Int,
        iceServers: List<PeerConnection.IceServer>,
        projectionCallback: MediaProjection.Callback,
    ) {
        stop()

        val rtcConfig = PeerConnection.RTCConfiguration(iceServers).apply {
            sdpSemantics = PeerConnection.SdpSemantics.UNIFIED_PLAN
            continualGatheringPolicy = PeerConnection.ContinualGatheringPolicy.GATHER_CONTINUALLY
        }

        val pc = peerConnectionFactory.createPeerConnection(rtcConfig, object : PeerConnection.Observer {
            override fun onSignalingChange(state: PeerConnection.SignalingState?) = Unit
            override fun onIceConnectionChange(state: PeerConnection.IceConnectionState?) {
                if (state != null) onIceStateChanged(state)
            }
            override fun onIceConnectionReceivingChange(receiving: Boolean) = Unit
            override fun onIceGatheringChange(state: PeerConnection.IceGatheringState?) = Unit
            override fun onIceCandidate(candidate: IceCandidate?) {
                if (candidate != null) onLocalIceCandidate(candidate)
            }
            override fun onIceCandidatesRemoved(candidates: Array<out IceCandidate>?) = Unit
            override fun onAddStream(stream: MediaStream?) = Unit
            override fun onRemoveStream(stream: MediaStream?) = Unit
            override fun onDataChannel(dc: DataChannel?) {
                dataChannel = dc
                dc?.registerObserver(object : DataChannel.Observer {
                    override fun onBufferedAmountChange(previousAmount: Long) = Unit
                    override fun onStateChange() = Unit
                    override fun onMessage(buffer: DataChannel.Buffer?) {
                        val data = buffer?.data ?: return
                        val bytes = ByteArray(data.remaining())
                        data.get(bytes)
                        onControlListener?.onControlPayload(String(bytes, Charsets.UTF_8))
                    }
                })
            }
            override fun onRenegotiationNeeded() = Unit
        }) ?: return

        peerConnection = pc

        val capturer = ScreenCapturerAndroid(consentData, projectionCallback)
        videoCapturer = capturer
        val textureHelper = SurfaceTextureHelper.create("TrinetraCaptureSurface", eglBase.eglBaseContext)
        surfaceTextureHelper = textureHelper

        val source = peerConnectionFactory.createVideoSource(capturer.isScreencast)
        videoSource = source
        capturer.initialize(textureHelper, context.applicationContext, source.capturerObserver)
        capturer.startCapture(width, height, 30)

        val track = peerConnectionFactory.createVideoTrack("TRINETRA_SCREEN_VIDEO", source)
        track.setEnabled(true)
        videoTrack = track

        val sender = pc.addTrack(track, listOf("trinetra-stream"))
        videoSender = sender
        applyQualityProfile("auto")
    }

    fun handleRemoteOffer(sdpOffer: String) {
        val pc = peerConnection ?: return
        val remoteDesc = SessionDescription(SessionDescription.Type.OFFER, sdpOffer)
        pc.setRemoteDescription(SimpleSdpObserver {
            pc.createAnswer(object : SimpleSdpObserver({}) {
                override fun onCreateSuccess(answer: SessionDescription?) {
                    if (answer == null) return
                    pc.setLocalDescription(SimpleSdpObserver {
                        onSdpAnswerCreated(answer.description)
                    }, answer)
                }
            }, MediaConstraints())
        }, remoteDesc)
    }

    fun addRemoteIceCandidate(candidate: String, sdpMid: String?, sdpMLineIndex: Int) {
        peerConnection?.addIceCandidate(IceCandidate(sdpMid, sdpMLineIndex, candidate))
    }

    fun applyQualityProfile(profile: String) {
        val sender = videoSender ?: return
        val params = sender.parameters ?: return
        val (maxBitrateBps, maxFps) = when (profile) {
            "1080p" -> 4_200_000 to 30
            "720p" -> 2_200_000 to 30
            "480p" -> 950_000 to 24
            else -> 2_800_000 to 30
        }
        params.encodings?.forEach { encoding ->
            encoding.maxBitrateBps = maxBitrateBps
            encoding.minBitrateBps = 300_000
            encoding.maxFramerate = maxFps
        }
        sender.parameters = params
    }

    fun sendControlAck(message: String) {
        val dc = dataChannel ?: return
        if (dc.state() == DataChannel.State.OPEN) {
            val bytes = message.toByteArray(Charsets.UTF_8)
            dc.send(DataChannel.Buffer(ByteBuffer.wrap(bytes), false))
        }
    }

    fun stop() {
        runCatching { videoCapturer?.stopCapture() }
        runCatching { videoCapturer?.dispose() }
        runCatching { surfaceTextureHelper?.dispose() }
        runCatching { videoTrack?.dispose() }
        runCatching { videoSource?.dispose() }
        runCatching { dataChannel?.close() }
        runCatching { peerConnection?.close() }
        runCatching { peerConnection?.dispose() }

        videoCapturer = null
        surfaceTextureHelper = null
        videoTrack = null
        videoSource = null
        videoSender = null
        dataChannel = null
        peerConnection = null
    }

    fun release() {
        stop()
        runCatching { peerConnectionFactory.dispose() }
        runCatching { eglBase.release() }
    }

    private open class SimpleSdpObserver(
        private val onSetSuccessAction: () -> Unit,
    ) : SdpObserver {
        override fun onCreateSuccess(desc: SessionDescription?) = Unit
        override fun onSetSuccess() = onSetSuccessAction()
        override fun onCreateFailure(error: String?) = Unit
        override fun onSetFailure(error: String?) = Unit
    }
}
