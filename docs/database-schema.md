# Firestore Database Schema

All data is strictly isolated per authenticated owner (`ownerId == uid`) and governed by [firestore.rules](../firebase/firestore.rules).

## Collections

### `users/{uid}`
- `uid`: string
- `email`: string
- `displayName`: string
- `createdAt`: ISO-8601 string
- `updatedAt`: ISO-8601 string
- `tokensRevokedAtMs`: number (backend-managed; invalidates older tokens on Logout All)

### `devices/{deviceId}`
- `id`: string
- `ownerId`: string (Firebase Auth UID)
- `name`: string
- `manufacturer`: string
- `model`: string
- `androidVersion`: string
- `status`: `'online' | 'offline' | 'busy'`
- `batteryLevel`: number | null
- `isCharging`: boolean
- `networkType`: string
- `quality`: `'excellent' | 'good' | 'fair' | 'poor' | 'unknown'`
- `accessibilityEnabled`: boolean
- `lastSeenAt`: ISO-8601 string
- `createdAt`: ISO-8601 string
- `revoked`: boolean (backend-managed)
- `tokenVersion`: number (incremented on revocation / logout-all)

### `pairing_requests/{pairingId}`
- `pairingId`: string
- `ownerId`: string
- `ownerEmail`: string
- `nonceHash`: string (SHA-256 hex of 256-bit nonce)
- `status`: `'pending' | 'approved' | 'expired' | 'rejected'`
- `expiresAtMs`: number
- `createdAt`: ISO-8601 string
- `approvedDeviceId`: string | null

### `active_sessions/{sessionId}`
- `sessionId`: string
- `ownerId`: string
- `deviceId`: string
- `deviceName`: string
- `status`: `'pending_consent' | 'active' | 'ended'`
- `startedAt`: ISO-8601 string
- `expiresAt`: ISO-8601 string
- `remoteControlEnabled`: boolean

### `session_history/{sessionId}`
- `sessionId`: string
- `ownerId`: string
- `deviceId`: string
- `deviceName`: string
- `startedAt`: ISO-8601 string
- `endedAt`: ISO-8601 string
- `durationSeconds`: number
- `endReason`: string
