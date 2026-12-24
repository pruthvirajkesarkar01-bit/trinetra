# TRINETRA Architecture & Protocol Specification

## 1. Component Overview

- **Web Dashboard (`web/`)**: React + TypeScript + Tailwind CSS SPA. Handles Firebase Auth, QR pairing UI, WebRTC video receiver, normalized remote input capture, and device/session settings.
- **Backend & Signaling (`server/`)**: Node.js + Express + TypeScript + `ws`. Validates Firebase ID tokens and device JWTs, coordinates single-use QR pairing, manages session authorization, vends ephemeral TURN credentials, and relays WebRTC signaling.
- **Android Client (`android/`)**: Kotlin + Jetpack Compose (`com.trinetra.app`). Handles QR pairing approval, foreground connection management, `MediaProjection` screen capture, WebRTC publishing, and gated `AccessibilityService` control.
- **Firebase**: Firebase Authentication + Cloud Firestore (`users`, `devices`, `pairing_requests`, `active_sessions`, `session_history`).
- **STUN / TURN (`infra/coturn/`)**: Provides NAT/CGNAT traversal using time-limited HMAC-SHA1 TURN REST credentials.

## 2. Firestore Collections

- `users/{uid}`: `{ email, displayName, createdAt, updatedAt, tokensRevokedAt }`
- `devices/{deviceId}`: `{ ownerId, name, model, manufacturer, androidVersion, status, batteryLevel, isCharging, networkType, lastSeenAt, createdAt, revoked }`
- `pairing_requests/{pairingId}`: `{ ownerId, nonceHash, status ('pending' | 'approved' | 'expired' | 'rejected'), expiresAt, createdAt, approvedDeviceId }`
- `active_sessions/{sessionId}`: `{ ownerId, deviceId, status ('pending_consent' | 'active' | 'ended'), startedAt, expiresAt, remoteControlEnabled, connectionQuality }`
- `session_history/{sessionId}`: `{ ownerId, deviceId, deviceName, startedAt, endedAt, endReason, durationSeconds }`

## 3. WebSocket Signaling & DataChannel Contracts

- **Signaling (`/ws`)**: Authenticated via `?token=<short_lived_ws_token>` or initial `auth` frame. Relays `sdp_offer`, `sdp_answer`, `ice_candidate`, `device_telemetry`, `session_end`, and `emergency_stop`.
- **WebRTC DataChannel (`trinetra-control`)**: Carries normalized input commands (`tap`, `swipe`, `scroll`, `key_input`, `nav_action`, `launch_app`) only when `remoteControlEnabled == true` and session token is valid.
