package com.trinetra.app

import com.trinetra.app.data.PairingPayloadParser
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PairingPayloadTest {

    @Test
    fun parsesValidTrinetraQrPayload() {
        val future = System.currentTimeMillis() + 60_000L
        val raw = """
            {"v":1,"app":"TRINETRA","pairingId":"pair_123456","nonce":"abcdefghijklmnop1234","expiresAt":$future}
        """.trimIndent()

        val result = PairingPayloadParser.parse(raw)
        assertTrue(result.isSuccess)
        val payload = result.getOrThrow()
        assertEquals("pair_123456", payload.pairingId)
        assertFalse(payload.isExpired())
    }

    @Test
    fun rejectsNonTrinetraOrShortNoncePayloads() {
        val badApp = """{"v":1,"app":"OTHER","pairingId":"pair_1234","nonce":"abcdefghijklmnop","expiresAt":9999999999999}"""
        assertTrue(PairingPayloadParser.parse(badApp).isFailure)

        val shortNonce = """{"v":1,"app":"TRINETRA","pairingId":"pair_1234","nonce":"short","expiresAt":9999999999999}"""
        assertTrue(PairingPayloadParser.parse(shortNonce).isFailure)
    }

    @Test
    fun detectsExpiredPayload() {
        val past = System.currentTimeMillis() - 5_000L
        val raw = """{"v":1,"app":"TRINETRA","pairingId":"pair_9999","nonce":"abcdefghijklmnop1234","expiresAt":$past}"""
        val payload = PairingPayloadParser.parse(raw).getOrThrow()
        assertTrue(payload.isExpired())
    }
}
