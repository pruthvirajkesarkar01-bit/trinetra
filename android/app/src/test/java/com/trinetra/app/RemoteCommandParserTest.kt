package com.trinetra.app

import com.trinetra.app.service.RemoteCommandParser
import com.trinetra.app.service.RemoteControlCommand
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class RemoteCommandParserTest {

    @Test
    fun parsesAndClampsTapAndSwipeCoordinates() {
        val tap = RemoteCommandParser.parse("""{"type":"tap","x":1.4,"y":-0.2}""").getOrThrow()
        assertTrue(tap is RemoteControlCommand.Tap)
        tap as RemoteControlCommand.Tap
        assertEquals(1f, tap.x, 0.001f)
        assertEquals(0f, tap.y, 0.001f)

        val pt = RemoteCommandParser.toScreenPoint(0.5f, 0.25f, 1080, 2400)
        assertEquals(540f, pt.first, 0.5f)
        assertEquals(600f, pt.second, 0.5f)
    }

    @Test
    fun validatesNavActionAndSanitizesLaunchPackage() {
        val nav = RemoteCommandParser.parse("""{"type":"nav_action","action":"home"}""").getOrThrow()
        assertEquals(RemoteControlCommand.NavAction("home"), nav)

        assertTrue(RemoteCommandParser.parse("""{"type":"nav_action","action":"root_shell"}""").isFailure)
        assertTrue(RemoteCommandParser.parse("""{"type":"launch_app","packageName":"bad;rm -rf"}""").isFailure)

        val app = RemoteCommandParser.parse("""{"type":"launch_app","packageName":"com.android.settings"}""").getOrThrow()
        assertEquals(RemoteControlCommand.LaunchApp("com.android.settings"), app)
    }
}
