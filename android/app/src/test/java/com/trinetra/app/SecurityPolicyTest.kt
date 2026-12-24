package com.trinetra.app

import com.trinetra.app.service.RemoteCommandParser
import com.trinetra.app.service.ScreenCaptureCoordinator
import com.trinetra.app.service.TrinetraAccessibilityService
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SecurityPolicyTest {

    @Test
    fun rejectsOversizedOrUnsupportedCommands() {
        assertTrue(RemoteCommandParser.parse("""{"type":"shell","cmd":"id"}""").isFailure)
        assertTrue(RemoteCommandParser.parse("""{"type":"text_input","text":""}""").isFailure)
        val longText = "a".repeat(800)
        val parsed = RemoteCommandParser.parse("""{"type":"text_input","text":"$longText"}""").getOrThrow()
        assertTrue(parsed is com.trinetra.app.service.RemoteControlCommand.TextInput)
        assertTrue((parsed as com.trinetra.app.service.RemoteControlCommand.TextInput).text.length == 500)
    }

    @Test
    fun remoteDispatchIsNoOpWhenCaptureSessionIsInactive() {
        ScreenCaptureCoordinator.markStopped("Security test reset")
        assertFalse(ScreenCaptureCoordinator.state.value.isCapturing)
        // Must not throw or dispatch when no authorized session is active
        TrinetraAccessibilityService.dispatchFromDataChannel("""{"type":"tap","x":0.5,"y":0.5}""")
    }
}
