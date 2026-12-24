# TRINETRA Testing & Physical Device QA Guide

## 1. Automated Verification Suites

### Backend (`server/`)
```bash
cd server
npm run lint && npm run build && npm test
```
Covers health checks, Firebase/JWT auth, device ownership isolation, single-use QR pairing, WebSocket signaling relay, live revocation close (`4003`), rate limiting (`429`), and payload bounds (`413`).

### Web Dashboard (`web/`)
```bash
cd web
npm run lint && npm run build && npm test
```
Covers Landing page, Authentication, Dashboard, QR Pairing lifecycle, Screen Viewer controls, Settings, and locked/view-only authorization gates.

### Android (`android/`)
```bash
cd android
./gradlew testDebugUnitTest lintDebug assembleDebug --no-daemon
```
Covers telemetry formatting, QR payload validation/expiry, STUN/TURN ICE JSON parsing, `MediaProjection` dimension scaling, remote command clamping/sanitization, and Android Lint security checks.

---

## 2. Physical Android Device Cross-Network Test Checklist

Test with the laptop on Wi-Fi and the physical Android device on **4G/5G Mobile Data** (with `coturn` reachable over HTTPS/WSS):

1. **Login & Registration**: Register a new account on the Web Dashboard, sign out, trigger password recovery, and sign back in.
2. **QR Device Pairing**:
   - Generate a QR code in **Pair Device**; wait 120s to confirm it expires and cannot be reused.
   - Generate a fresh QR code, scan with Android CameraX, verify account email in the confirmation dialog, and tap **Approve Pairing**.
   - Confirm the device immediately appears on the Web Dashboard with battery/network telemetry.
3. **Permission Handling**:
   - Tap **Start Session** on Web -> verify Android displays the incoming session prompt and official OS `MediaProjection` consent dialog.
   - Decline once -> confirm capture does not start and Web receives cancellation.
   - Approve -> verify ongoing notification with **Stop Sharing** appears.
4. **WebRTC Connectivity & Live Streaming**:
   - Verify live Android screen renders on Web across Wi-Fi <-> Mobile Data.
   - Switch quality presets (`1080p`, `720p`, `480p`) and verify adaptive bitrate/FPS telemetry updates.
5. **Remote Interaction & OS Restrictions**:
   - Enable TRINETRA in Android **Settings -> Accessibility** manually (on Android 13+, allow restricted settings in App Info if sideloaded).
   - Verify the **"TRINETRA Control Active · STOP"** overlay appears during an active session.
   - Test tap, swipe, scroll, Back/Home/Recents, text input in a normal input field, and verify text injection is skipped in password fields and `FLAG_SECURE` apps remain blacked out.
6. **Network Interruptions**:
   - Toggle Airplane mode briefly or switch Android from Wi-Fi to 5G -> verify automatic ICE restart / WebSocket reconnection recovery.
7. **Session Termination & Device Revocation**:
   - Tap **STOP** on the Android overlay or **Stop Sharing** in the notification -> verify stream ends immediately and logs to **Session History**.
   - Revoke the device in **Settings** -> verify the Android WebSocket closes (`4003`) and cannot reconnect.
   - Test **Logout From All Devices** -> verify existing web and Android tokens are rejected (`401`).
