package com.trinetra.app.data

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import com.trinetra.app.BuildConfig

data class StoredPairingSession(
    val deviceId: String,
    val deviceToken: String,
    val ownerEmail: String,
)

class SecureTokenStore(context: Context) {
    private val prefs: SharedPreferences by lazy {
        val masterKey = MasterKey.Builder(context.applicationContext)
            .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
            .build()

        EncryptedSharedPreferences.create(
            context.applicationContext,
            PREFS_NAME,
            masterKey,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
        )
    }

    fun getServerBaseUrl(): String {
        return prefs.getString(KEY_SERVER_URL, BuildConfig.DEFAULT_API_BASE_URL)
            ?.trim()
            ?.removeSuffix("/")
            ?.ifEmpty { BuildConfig.DEFAULT_API_BASE_URL }
            ?: BuildConfig.DEFAULT_API_BASE_URL
    }

    fun setServerBaseUrl(url: String) {
        prefs.edit().putString(KEY_SERVER_URL, url.trim().removeSuffix("/")).apply()
    }

    fun savePairing(deviceId: String, deviceToken: String, ownerEmail: String) {
        prefs.edit()
            .putString(KEY_DEVICE_ID, deviceId)
            .putString(KEY_DEVICE_TOKEN, deviceToken)
            .putString(KEY_OWNER_EMAIL, ownerEmail)
            .apply()
    }

    fun loadPairing(): StoredPairingSession? {
        val id = prefs.getString(KEY_DEVICE_ID, null) ?: return null
        val token = prefs.getString(KEY_DEVICE_TOKEN, null) ?: return null
        val email = prefs.getString(KEY_OWNER_EMAIL, "") ?: ""
        return StoredPairingSession(deviceId = id, deviceToken = token, ownerEmail = email)
    }

    fun clearPairing() {
        prefs.edit()
            .remove(KEY_DEVICE_ID)
            .remove(KEY_DEVICE_TOKEN)
            .remove(KEY_OWNER_EMAIL)
            .apply()
    }

    companion object {
        private const val PREFS_NAME = "trinetra_secure_creds"
        private const val KEY_DEVICE_ID = "device_id"
        private const val KEY_DEVICE_TOKEN = "device_token"
        private const val KEY_OWNER_EMAIL = "owner_email"
        private const val KEY_SERVER_URL = "server_base_url"
    }
}
