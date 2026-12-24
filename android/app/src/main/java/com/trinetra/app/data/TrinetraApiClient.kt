package com.trinetra.app.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.util.concurrent.TimeUnit

data class PairingInspectResult(
    val pairingId: String,
    val ownerEmail: String,
    val expiresAtMs: Long,
)

data class PairingApproveResult(
    val deviceId: String,
    val deviceToken: String,
    val ownerEmail: String,
)

class TrinetraApiClient {
    private val client = OkHttpClient.Builder()
        .connectTimeout(12, TimeUnit.SECONDS)
        .readTimeout(15, TimeUnit.SECONDS)
        .build()

    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()

    private fun parseJsonObject(raw: String, httpCode: Int, fallbackPrefix: String): JSONObject {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) return JSONObject()
        if (trimmed.startsWith("{")) {
            val parsed = runCatching { JSONObject(trimmed) }.getOrNull()
            if (parsed != null) return parsed
        }
        val cleanSnippet = trimmed.replace(Regex("\\s+"), " ").take(120)
        val friendly = if (httpCode == 429) {
            "Too many pairing attempts. Wait 30 seconds and try again."
        } else {
            "$fallbackPrefix ($httpCode): $cleanSnippet"
        }
        throw IllegalStateException(friendly)
    }

    suspend fun inspectPairing(
        baseUrl: String,
        payload: PairingPayload,
    ): Result<PairingInspectResult> = withContext(Dispatchers.IO) {
        runCatching {
            val bodyJson = JSONObject()
                .put("pairingId", payload.pairingId)
                .put("nonce", payload.nonce)
                .toString()

            val req = Request.Builder()
                .url("${baseUrl.removeSuffix("/")}/api/pairing/inspect")
                .post(bodyJson.toRequestBody(jsonMediaType))
                .build()

            client.newCall(req).execute().use { res ->
                val raw = res.body?.string().orEmpty()
                val json = parseJsonObject(raw, res.code, "Inspect failed")
                if (!res.isSuccessful) {
                    throw IllegalStateException(json.optString("error", "Inspect failed (${res.code})"))
                }
                PairingInspectResult(
                    pairingId = json.getString("pairingId"),
                    ownerEmail = json.getString("ownerEmail"),
                    expiresAtMs = json.getLong("expiresAt"),
                )
            }
        }
    }

    suspend fun approvePairing(
        baseUrl: String,
        payload: PairingPayload,
        telemetry: DeviceTelemetry,
    ): Result<PairingApproveResult> = withContext(Dispatchers.IO) {
        runCatching {
            val bodyJson = JSONObject()
                .put("pairingId", payload.pairingId)
                .put("nonce", payload.nonce)
                .put("deviceName", telemetry.deviceName)
                .put("manufacturer", telemetry.manufacturer)
                .put("model", telemetry.model)
                .put("androidVersion", telemetry.androidVersion)
                .put("accessibilityEnabled", telemetry.accessibilityEnabled)
                .toString()

            val req = Request.Builder()
                .url("${baseUrl.removeSuffix("/")}/api/pairing/approve")
                .post(bodyJson.toRequestBody(jsonMediaType))
                .build()

            client.newCall(req).execute().use { res ->
                val raw = res.body?.string().orEmpty()
                val json = parseJsonObject(raw, res.code, "Approval failed")
                if (!res.isSuccessful) {
                    throw IllegalStateException(json.optString("error", "Approval failed (${res.code})"))
                }
                PairingApproveResult(
                    deviceId = json.getString("deviceId"),
                    deviceToken = json.getString("deviceToken"),
                    ownerEmail = json.getString("ownerEmail"),
                )
            }
        }
    }

    suspend fun rejectPairing(
        baseUrl: String,
        payload: PairingPayload,
    ): Result<Unit> = withContext(Dispatchers.IO) {
        runCatching {
            val bodyJson = JSONObject()
                .put("pairingId", payload.pairingId)
                .put("nonce", payload.nonce)
                .toString()

            val req = Request.Builder()
                .url("${baseUrl.removeSuffix("/")}/api/pairing/reject")
                .post(bodyJson.toRequestBody(jsonMediaType))
                .build()

            client.newCall(req).execute().use { res ->
                if (!res.isSuccessful) {
                    throw IllegalStateException("Reject failed (${res.code})")
                }
            }
        }
    }
}
