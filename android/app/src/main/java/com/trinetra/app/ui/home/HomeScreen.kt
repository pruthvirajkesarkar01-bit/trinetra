package com.trinetra.app.ui.home

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.BatteryChargingFull
import androidx.compose.material.icons.outlined.BatteryStd
import androidx.compose.material.icons.outlined.Cast
import androidx.compose.material.icons.outlined.QrCodeScanner
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.Shield
import androidx.compose.material.icons.outlined.Smartphone
import androidx.compose.material.icons.outlined.StopCircle
import androidx.compose.material.icons.outlined.Wifi
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.trinetra.app.data.ConnectionState
import com.trinetra.app.data.DeviceTelemetry
import com.trinetra.app.ui.components.TrinetraLogoHeader
import com.trinetra.app.ui.theme.Amber400
import com.trinetra.app.ui.theme.Azure400
import com.trinetra.app.ui.theme.Emerald400
import com.trinetra.app.ui.theme.Navy800
import com.trinetra.app.ui.theme.Navy900
import com.trinetra.app.ui.theme.Rose500
import com.trinetra.app.ui.theme.SlateBorder

@Composable
fun HomeScreen(
    telemetry: DeviceTelemetry,
    connectionState: ConnectionState,
    statusBanner: String?,
    onRefreshTelemetry: () -> Unit,
    onOpenPairing: () -> Unit,
    onStartSharing: () -> Unit,
    onStopSharing: () -> Unit,
    onOpenSettings: () -> Unit,
) {
    val scroll = rememberScrollState()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(scroll)
            .padding(horizontal = 20.dp, vertical = 18.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        // Header row
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            TrinetraLogoHeader()
            IconButton(onClick = onOpenSettings) {
                Icon(
                    imageVector = Icons.Outlined.Settings,
                    contentDescription = "Settings",
                    tint = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }

        // Connection Status Card
        Card(
            colors = CardDefaults.cardColors(containerColor = Navy900),
            border = BorderStroke(1.dp, SlateBorder),
            shape = RoundedCornerShape(18.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(18.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Connection Status",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    StatusPill(connectionState)
                }

                Text(
                    text = telemetry.deviceName,
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onBackground
                )

                Text(
                    text = if (connectionState == ConnectionState.SHARING) {
                        "Live capture is active. An ongoing notification lets you stop at any time."
                    } else {
                        "Screen sharing only starts after explicit MediaProjection system approval."
                    },
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }

        if (statusBanner != null) {
            Surface(
                color = Navy800,
                border = BorderStroke(1.dp, Azure400.copy(alpha = 0.4f)),
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = statusBanner,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurface,
                    modifier = Modifier.padding(14.dp)
                )
            }
        }

        // Primary Controls
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            if (connectionState == ConnectionState.SHARING) {
                Button(
                    onClick = onStopSharing,
                    colors = ButtonDefaults.buttonColors(containerColor = Rose500),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(50.dp)
                ) {
                    Icon(Icons.Outlined.StopCircle, contentDescription = null)
                    Spacer(Modifier.width(8.dp))
                    Text("Stop Screen Sharing", fontWeight = FontWeight.SemiBold)
                }
            } else {
                Button(
                    onClick = onStartSharing,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(50.dp)
                ) {
                    Icon(Icons.Outlined.Cast, contentDescription = null)
                    Spacer(Modifier.width(8.dp))
                    Text("Start Screen Sharing", fontWeight = FontWeight.SemiBold)
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                OutlinedButton(
                    onClick = onOpenPairing,
                    border = BorderStroke(1.dp, SlateBorder),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier
                        .weight(1f)
                        .height(48.dp)
                ) {
                    Icon(Icons.Outlined.QrCodeScanner, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Pair Device")
                }

                OutlinedButton(
                    onClick = onOpenSettings,
                    border = BorderStroke(1.dp, SlateBorder),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier
                        .weight(1f)
                        .height(48.dp)
                ) {
                    Icon(Icons.Outlined.Settings, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Settings")
                }
            }
        }

        // Supported Android Telemetry Card
        Card(
            colors = CardDefaults.cardColors(containerColor = Navy900),
            border = BorderStroke(1.dp, SlateBorder),
            shape = RoundedCornerShape(18.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(18.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Device Information",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.SemiBold
                    )
                    IconButton(onClick = onRefreshTelemetry, modifier = Modifier.size(32.dp)) {
                        Icon(
                            imageVector = Icons.Outlined.Refresh,
                            contentDescription = "Refresh device telemetry",
                            tint = Azure400,
                            modifier = Modifier.size(18.dp)
                        )
                    }
                }

                TelemetryRow(Icons.Outlined.Smartphone, "Manufacturer", telemetry.manufacturer)
                TelemetryRow(Icons.Outlined.Smartphone, "Model", telemetry.model)
                TelemetryRow(Icons.Outlined.Shield, "OS Version", "${telemetry.androidVersion} (API ${telemetry.sdkInt})")
                TelemetryRow(
                    icon = if (telemetry.isCharging) Icons.Outlined.BatteryChargingFull else Icons.Outlined.BatteryStd,
                    label = "Battery",
                    value = telemetry.batteryPercent?.let {
                        "$it%${if (telemetry.isCharging) " · Charging" else ""}"
                    } ?: "Unavailable"
                )
                TelemetryRow(Icons.Outlined.Wifi, "Network", telemetry.networkStatus)
                TelemetryRow(
                    icon = Icons.Outlined.Shield,
                    label = "Remote Control",
                    value = if (telemetry.accessibilityEnabled) "Accessibility Enabled" else "Disabled (View-only)"
                )
            }
        }
    }
}

@Composable
private fun StatusPill(state: ConnectionState) {
    val color = when (state) {
        ConnectionState.SHARING -> Emerald400
        ConnectionState.PAIRED_IDLE -> Azure400
        ConnectionState.UNPAIRED -> Amber400
        ConnectionState.DISCONNECTED -> Rose500
    }
    Surface(
        color = color.copy(alpha = 0.14f),
        border = BorderStroke(1.dp, color.copy(alpha = 0.35f)),
        shape = RoundedCornerShape(999.dp)
    ) {
        Text(
            text = state.label,
            style = MaterialTheme.typography.labelSmall,
            color = color,
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
        )
    }
}

@Composable
private fun TelemetryRow(icon: ImageVector, label: String, value: String) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.size(16.dp)
            )
            Text(
                text = label,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
        Text(
            text = value,
            style = MaterialTheme.typography.bodySmall,
            fontWeight = FontWeight.Medium,
            color = Color.White
        )
    }
}
