package com.trinetra.app.network

import android.os.Handler
import android.os.Looper
import com.trinetra.app.data.DeviceTelemetry
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONArray
import org.json.JSONObject
import org.webrtc.PeerConnection
import java.util.concurrent.TimeUnit
import kotlin.math.min

sealed interface SignalingEvent {
    data object Connected : SignalingEvent
    data class Disconnected(val reason: String) : SignalingEvent
    data class SessionRequested(
        val sessionId: String,
        val iceServers: List<PeerConnection.IceServer>,
    ) : SignalingEvent
    data class SdpOfferReceived(val sessionId: String, val sdp: String) : SignalingEvent
    data class IceCandidateReceived(
        val sessionId: String,
        val candidate: String,
        val sdpMid: String?,
        val sdpMLineIndex: Int,
    ) : SignalingEvent
    data class QualityProfileChanged(val sessionId: String, val quality: String) : SignalingEvent
    data class SessionEnded(val sessionId: String, val reason: String) : SignalingEvent
}

object IceServerJsonParser {
    fun parseIceServers(array: JSONArray?): List<PeerConnection.IceServer> {
        if (array == null) {
            return listOf(
                PeerConnection.IceServer.builder("stun:stun.l.google.com:19302").createIceServer()
            )
        }
        val list = mutableListOf<PeerConnection.IceServer>()
        for (i in 0 until array.length()) {
            val item = array.optJSONObject(i) ?: continue
            val urls = mutableListOf<String>()
            val rawUrls = item.opt("urls")
            when (rawUrls) {
                is String -> urls.add(rawUrls)
                is JSONArray -> {
                    for (j in 0 until rawUrls.length()) {
                        rawUrls.optString(j).takeIf { it.isNotBlank() }?.let(urls::add)
                    }
                }
            }
            if (urls.isEmpty()) continue
            val builder = PeerConnection.IceServer.builder(urls)
            val user = item.optString("username", "")
            val cred = item.optString("credential", "")
            if (user.isNotBlank() && cred.isNotBlank()) {
                builder.setUsername(user).setPassword(cred)
            }
            list.add(builder.createIceServer())
        }
        return list.ifEmpty {
            listOf(PeerConnection.IceServer.builder("stun:stun.l.google.com:19302").createIceServer())
        }
    }
}

class SignalingClient(
    private val onEvent: (SignalingEvent) -> Unit,
) {
    private val client = OkHttpClient.Builder()
        .pingInterval(20, TimeUnit.SECONDS)
        .connectTimeout(12, TimeUnit.SECONDS)
        .build()

    private val mainHandler = Handler(Looper.getMainLooper())
    private val socketSeq = java.util.concurrent.atomic.AtomicLong(0L)
    @Volatile
    private var activeSocketId: Long = 0L
    @Volatile
    private var webSocket: WebSocket? = null
    @Volatile
    private var socketOpenedOrConnecting = false
    private var baseUrl: String = ""
    private var deviceToken: String = ""
    private var intentionallyClosed = false
    private var reconnectAttempt = 0

    fun connect(serverBaseUrl: String, token: String) {
        val cleanUrl = serverBaseUrl.trim().removeSuffix("/")
        if (
            !intentionallyClosed &&
            socketOpenedOrConnecting &&
            webSocket != null &&
            baseUrl == cleanUrl &&
            deviceToken == token
        ) {
            return
        }
        baseUrl = cleanUrl
        deviceToken = token
        intentionallyClosed = false
        reconnectAttempt = 0
        openSocket()
    }

    private fun toWsUrl(httpUrl: String): String {
        val wsBase = when {
            httpUrl.startsWith("https://") -> "wss://${httpUrl.removePrefix("https://")}"
            httpUrl.startsWith("http://") -> "ws://${httpUrl.removePrefix("http://")}"
            else -> httpUrl
        }
        return "$wsBase/ws?role=android&token=${java.net.URLEncoder.encode(deviceToken, "UTF-8")}"
    }

    private fun openSocket() {
        mainHandler.removeCallbacksAndMessages(null)
        val myId = socketSeq.incrementAndGet()
        activeSocketId = myId
        val previous = webSocket
        webSocket = null
        socketOpenedOrConnecting = true
        previous?.close(1000, "Reconnecting")

        val request = Request.Builder().url(toWsUrl(baseUrl)).build()
        webSocket = client.newWebSocket(request, object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) {
                if (activeSocketId != myId) return
                reconnectAttempt = 0
                onEvent(SignalingEvent.Connected)
            }

            override fun onMessage(webSocket: WebSocket, text: String) {
                if (activeSocketId != myId) return
                parseAndDispatch(text)
            }

            override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                if (activeSocketId != myId) return
                this@SignalingClient.webSocket = null
                socketOpenedOrConnecting = false
                onEvent(SignalingEvent.Disconnected(reason.ifBlank { "Closed ($code)" }))
                scheduleReconnectIfNeeded()
            }

            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                if (activeSocketId != myId) return
                this@SignalingClient.webSocket = null
                socketOpenedOrConnecting = false
                onEvent(SignalingEvent.Disconnected(t.message ?: "Connection lost"))
                scheduleReconnectIfNeeded()
            }
        })
    }

    private fun scheduleReconnectIfNeeded() {
        if (intentionallyClosed || deviceToken.isBlank()) return
        mainHandler.removeCallbacksAndMessages(null)
        val delayMs = min(30_000L, 2_000L * (1L shl min(reconnectAttempt, 4)))
        reconnectAttempt += 1
        mainHandler.postDelayed({
            if (!intentionallyClosed && this@SignalingClient.webSocket == null) {
                openSocket()
            }
        }, delayMs)
    }

    private fun parseAndDispatch(text: String) {
        val json = runCatching { JSONObject(text) }.getOrNull() ?: return
        when (json.optString("type")) {
            "session_request" -> {
                val sid = json.optString("sessionId", "")
                if (sid.isNotBlank()) {
                    val ice = IceServerJsonParser.parseIceServers(json.optJSONArray("iceServers"))
                    onEvent(SignalingEvent.SessionRequested(sid, ice))
                }
            }
            "sdp_offer" -> {
                val sid = json.optString("sessionId", "")
                val sdp = json.optString("sdp", "")
                if (sid.isNotBlank() && sdp.isNotBlank()) {
                    onEvent(SignalingEvent.SdpOfferReceived(sid, sdp))
                }
            }
            "ice_candidate" -> {
                val sid = json.optString("sessionId", "")
                val cand = json.optString("candidate", "")
                if (sid.isNotBlank() && cand.isNotBlank()) {
                    onEvent(
                        SignalingEvent.IceCandidateReceived(
                            sessionId = sid,
                            candidate = cand,
                            sdpMid = json.optString("sdpMid", "").takeIf { it.isNotBlank() },
                            sdpMLineIndex = json.optInt("sdpMLineIndex", 0),
                        )
                    )
                }
            }
            "quality_profile" -> {
                val sid = json.optString("sessionId", "")
                val q = json.optString("quality", "auto")
                if (sid.isNotBlank()) {
                    onEvent(SignalingEvent.QualityProfileChanged(sid, q))
                }
            }
            "session_end", "emergency_stop" -> {
                val sid = json.optString("sessionId", "")
                val reason = json.optString("reason", "Session ended")
                if (sid.isNotBlank()) {
                    onEvent(SignalingEvent.SessionEnded(sid, reason))
                }
            }
        }
    }

    fun sendConsentGranted(sessionId: String, width: Int, height: Int) {
        sendJson(
            JSONObject()
                .put("type", "consent_granted")
                .put("sessionId", sessionId)
                .put("width", width)
                .put("height", height)
        )
    }

    fun sendConsentDeclined(sessionId: String, reason: String = "Declined by Android user") {
        sendJson(
            JSONObject()
                .put("type", "consent_declined")
                .put("sessionId", sessionId)
                .put("reason", reason)
        )
    }

    fun sendSdpAnswer(sessionId: String, sdp: String) {
        sendJson(
            JSONObject()
                .put("type", "sdp_answer")
                .put("sessionId", sessionId)
                .put("sdp", sdp)
        )
    }

    fun sendIceCandidate(sessionId: String, candidate: String, sdpMid: String?, sdpMLineIndex: Int) {
        sendJson(
            JSONObject()
                .put("type", "ice_candidate")
                .put("sessionId", sessionId)
                .put("candidate", candidate)
                .put("sdpMid", sdpMid)
                .put("sdpMLineIndex", sdpMLineIndex)
        )
    }

    fun sendTelemetry(telemetry: DeviceTelemetry) {
        sendJson(
            JSONObject()
                .put("type", "device_telemetry")
                .put("batteryLevel", telemetry.batteryPercent)
                .put("isCharging", telemetry.isCharging)
                .put("networkType", telemetry.networkStatus)
                .put("quality", if (telemetry.networkStatus.contains("Wi-Fi")) "excellent" else "good")
                .put("accessibilityEnabled", telemetry.accessibilityEnabled)
        )
    }

    fun sendEmergencyStop(sessionId: String) {
        sendJson(
            JSONObject()
                .put("type", "emergency_stop")
                .put("sessionId", sessionId)
        )
    }

    private fun sendJson(obj: JSONObject) {
        webSocket?.send(obj.toString())
    }

    fun disconnect() {
        intentionallyClosed = true
        mainHandler.removeCallbacksAndMessages(null)
        webSocket?.close(1000, "Client disconnected")
        webSocket = null
    }
}
