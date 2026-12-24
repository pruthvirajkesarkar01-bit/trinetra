package com.trinetra.app

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import com.trinetra.app.ui.TrinetraViewModel
import com.trinetra.app.ui.home.HomeScreen
import com.trinetra.app.ui.pairing.PairingScreen
import com.trinetra.app.ui.settings.SettingsScreen
import com.trinetra.app.ui.theme.Navy900
import com.trinetra.app.ui.theme.Rose500
import com.trinetra.app.ui.theme.TrinetraTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            TrinetraTheme {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = MaterialTheme.colorScheme.background
                ) {
                    TrinetraAppNav()
                }
            }
        }
    }
}

@Composable
fun TrinetraAppNav(viewModel: TrinetraViewModel = viewModel()) {
    val navController = rememberNavController()
    val state by viewModel.uiState.collectAsState()
    val lifecycleOwner = LocalLifecycleOwner.current
    val context = LocalContext.current

    val mediaProjectionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        viewModel.onMediaProjectionConsentResult(result.resultCode, result.data)
    }

    val launchScreenSharePrompt = {
        val mpm = context.getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        mediaProjectionLauncher.launch(mpm.createScreenCaptureIntent())
    }

    val notificationPermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) {
        launchScreenSharePrompt()
    }

    val requestStartScreenSharing = {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (granted) {
                launchScreenSharePrompt()
            } else {
                notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        } else {
            launchScreenSharePrompt()
        }
    }

    val incomingSession = state.incomingSession
    if (incomingSession != null && !state.captureState.isCapturing) {
        AlertDialog(
            onDismissRequest = { viewModel.declineIncomingSession(incomingSession.sessionId) },
            containerColor = Navy900,
            title = { Text("Remote Screen Session Request", fontWeight = FontWeight.SemiBold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = "Your paired TRINETRA Web Console (${state.pairedOwnerEmail ?: "Owner"}) requested to view your screen.",
                        style = MaterialTheme.typography.bodySmall
                    )
                    Text(
                        text = "Tap Continue to review Android's official screen-capture consent dialog. You can stop sharing at any moment.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            },
            confirmButton = {
                Button(onClick = requestStartScreenSharing) {
                    Text("Continue")
                }
            },
            dismissButton = {
                TextButton(onClick = { viewModel.declineIncomingSession(incomingSession.sessionId) }) {
                    Text("Decline", color = Rose500)
                }
            }
        )
    }

    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                viewModel.refreshTelemetry()
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    NavHost(
        navController = navController,
        startDestination = "home",
        modifier = Modifier.safeDrawingPadding()
    ) {
        composable("home") {
            HomeScreen(
                telemetry = state.telemetry,
                connectionState = state.connectionState,
                statusBanner = state.statusBanner,
                onRefreshTelemetry = viewModel::refreshTelemetry,
                onOpenPairing = { navController.navigate("pairing") },
                onStartSharing = requestStartScreenSharing,
                onStopSharing = viewModel::onStopScreenSharing,
                onOpenSettings = { navController.navigate("settings") },
            )
        }
        composable("pairing") {
            PairingScreen(
                serverBaseUrl = state.serverBaseUrl,
                pairingBusy = state.pairingBusy,
                pairingError = state.pairingError,
                pendingApproval = state.pendingApproval,
                onServerUrlChange = viewModel::updateServerBaseUrl,
                onQrScanned = viewModel::inspectQrPayload,
                onApprovePairing = {
                    viewModel.approvePendingPairing {
                        navController.popBackStack()
                    }
                },
                onRejectPairing = viewModel::rejectPendingPairing,
                onClearError = viewModel::clearPairingError,
                onBack = { navController.popBackStack() },
            )
        }
        composable("settings") {
            SettingsScreen(
                telemetry = state.telemetry,
                onBack = { navController.popBackStack() },
                onUnpair = {
                    viewModel.onResetPairing()
                    navController.popBackStack()
                }
            )
        }
    }
}
