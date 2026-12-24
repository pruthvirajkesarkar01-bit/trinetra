package com.trinetra.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val Navy950 = Color(0xFF050B16)
val Navy900 = Color(0xFF0A1324)
val Navy800 = Color(0xFF101D36)
val SlateBorder = Color(0xFF1E293B)
val Azure500 = Color(0xFF3B82F6)
val Azure400 = Color(0xFF60A5FA)
val Emerald400 = Color(0xFF34D399)
val Amber400 = Color(0xFFFBBF24)
val Rose500 = Color(0xFFF43F5E)

private val TrinetraColorScheme = darkColorScheme(
    primary = Azure500,
    onPrimary = Color(0xFFFFFFFF),
    background = Navy950,
    onBackground = Color(0xFFF1F5F9),
    surface = Navy900,
    onSurface = Color(0xFFF1F5F9),
    surfaceVariant = Navy800,
    onSurfaceVariant = Color(0xFF94A3B8),
    outline = SlateBorder,
    error = Rose500,
)

@Composable
fun TrinetraTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = TrinetraColorScheme,
        content = content
    )
}
