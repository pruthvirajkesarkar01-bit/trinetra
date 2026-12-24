package com.trinetra.app.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.trinetra.app.ui.theme.Azure400
import com.trinetra.app.ui.theme.Navy800
import com.trinetra.app.ui.theme.SlateBorder

@Composable
fun TrinetraLogoHeader(modifier: Modifier = Modifier) {
    Row(
        modifier = modifier,
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Box(
            modifier = Modifier
                .size(44.dp)
                .clip(RoundedCornerShape(12.dp))
                .background(Navy800)
                .border(1.dp, SlateBorder, RoundedCornerShape(12.dp)),
            contentAlignment = Alignment.Center
        ) {
            Canvas(modifier = Modifier.size(26.dp)) {
                val w = size.width
                val h = size.height
                val shield = Path().apply {
                    moveTo(w * 0.5f, h * 0.08f)
                    lineTo(w * 0.85f, h * 0.22f)
                    lineTo(w * 0.85f, h * 0.50f)
                    cubicTo(w * 0.85f, h * 0.73f, w * 0.68f, h * 0.88f, w * 0.5f, h * 0.94f)
                    cubicTo(w * 0.32f, h * 0.88f, w * 0.15f, h * 0.73f, w * 0.15f, h * 0.50f)
                    lineTo(w * 0.15f, h * 0.22f)
                    close()
                }
                drawPath(
                    path = shield,
                    color = Azure400,
                    style = Stroke(width = 2.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round)
                )

                val eye = Path().apply {
                    moveTo(w * 0.30f, h * 0.50f)
                    quadraticTo(w * 0.50f, h * 0.34f, w * 0.70f, h * 0.50f)
                    quadraticTo(w * 0.50f, h * 0.66f, w * 0.30f, h * 0.50f)
                    close()
                }
                drawPath(
                    path = eye,
                    color = Azure400,
                    style = Stroke(width = 1.7.dp.toPx(), join = StrokeJoin.Round)
                )
                drawCircle(
                    color = Azure400,
                    radius = w * 0.07f,
                    center = Offset(w * 0.50f, h * 0.50f)
                )
            }
        }

        Column {
            Text(
                text = "TRINETRA",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
                letterSpacing = 2.sp,
                color = MaterialTheme.colorScheme.onBackground
            )
            Text(
                text = "shiva is watching you",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}
