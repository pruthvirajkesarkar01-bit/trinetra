package com.trinetra.app

import com.trinetra.app.service.CaptureDimensionCalculator
import com.trinetra.app.service.ScreenCaptureCoordinator
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ScreenCaptureCoordinatorTest {

    @Test
    fun computeScaledDimensionsMaintainsAspectAndEvenAlignment() {
        val dims = CaptureDimensionCalculator.computeScaledDimensions(
            rawWidth = 1080,
            rawHeight = 2400,
            densityDpi = 420,
            maxDimension = 1280,
        )
        assertEquals(1280, dims.height)
        assertEquals(576, dims.width)
        assertEquals(0, dims.width % 2)
        assertEquals(0, dims.height % 2)
    }

    @Test
    fun coordinatorTracksActiveAndRevokedLifecycle() {
        ScreenCaptureCoordinator.markStopped("reset")
        assertFalse(ScreenCaptureCoordinator.state.value.isCapturing)

        ScreenCaptureCoordinator.updateActive(width = 720, height = 1280)
        ScreenCaptureCoordinator.incrementFrameCount()
        assertTrue(ScreenCaptureCoordinator.state.value.isCapturing)
        assertEquals(1L, ScreenCaptureCoordinator.state.value.framesCaptured)

        ScreenCaptureCoordinator.markStopped("Permission revoked")
        assertFalse(ScreenCaptureCoordinator.state.value.isCapturing)
        assertEquals("Permission revoked", ScreenCaptureCoordinator.state.value.lastStopReason)
        assertNull(ScreenCaptureCoordinator.consumeConsentResult())
    }
}
