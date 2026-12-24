package com.trinetra.app.data

import org.json.JSONObject

data class PairingPayload(
    val version: Int,
    val app: String,
    val pairingId: String,
    val nonce: String,
    val expiresAtMs: Long,
) {
    fun isExpired(nowMs: Long = System.currentTimeMillis()): Boolean = nowMs > expiresAtMs
}

object PairingPayloadParser {
    fun parse(raw: String): Result<PairingPayload> {
        return runCatching {
            val trimmed = raw.trim()
            require(trimmed.startsWith("{")) {
                "Invalid pairing code. Scan the QR image or click 'Copy QR JSON' on the Web Dashboard."
            }
            val json = JSONObject(trimmed)
            val version = json.optInt("v", -1)
            val app = json.optString("app", "")
            val pairingId = json.optString("pairingId", "").trim()
            val nonce = json.optString("nonce", "").trim()
            val expiresAt = json.optLong("expiresAt", -1L)

            require(version == 1) { "Unsupported pairing protocol version" }
            require(app == "TRINETRA") { "QR code does not belong to TRINETRA" }
            require(pairingId.length >= 4) { "Missing pairing identifier" }
            require(nonce.length >= 16) { "Missing cryptographic nonce" }
            require(expiresAt > 0L) { "Missing expiration timestamp" }

            PairingPayload(
                version = version,
                app = app,
                pairingId = pairingId,
                nonce = nonce,
                expiresAtMs = expiresAt,
            )
        }
    }
}
