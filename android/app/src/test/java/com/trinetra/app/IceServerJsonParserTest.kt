package com.trinetra.app

import com.trinetra.app.network.IceServerJsonParser
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test

class IceServerJsonParserTest {

    @Test
    fun parsesStunAndTurnCredentialsFromJsonArray() {
        val arr = JSONArray()
            .put(JSONObject().put("urls", "stun:stun.l.google.com:19302"))
            .put(
                JSONObject()
                    .put("urls", JSONArray().put("turn:turn.trinetra.io:3478"))
                    .put("username", "1735000000:dev_1")
                    .put("credential", "hmacBase64=")
            )

        val servers = IceServerJsonParser.parseIceServers(arr)
        assertEquals(2, servers.size)
        assertEquals("1735000000:dev_1", servers[1].username)
        assertEquals("hmacBase64=", servers[1].password)
    }

    @Test
    fun fallsBackToDefaultStunWhenArrayIsNull() {
        val servers = IceServerJsonParser.parseIceServers(null)
        assertEquals(1, servers.size)
    }
}
