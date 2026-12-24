# TRINETRA

**Tagline:** *shiva is watching you*

TRINETRA is a consent-first, security-hardened Android Remote Support and Remote Screen Control platform. It enables an authenticated operator to view and assist their own paired Android device over the internet via a responsive Web Dashboard using WebRTC (DTLS-SRTP), authenticated WebSocket signaling, STUN/TURN traversal, Firebase Auth/Firestore, and lawful Android APIs (`MediaProjection` + explicitly disclosed `AccessibilityService`).

---

## Core Security & Consent Guarantees

- **Explicit `MediaProjection` Consent:** Screen capture only starts after the user confirms Android's official system screen-capture dialog per session, accompanied by an ongoing notification with an immediate **Stop Sharing** action.
- **Transparent `AccessibilityService`:** Remote taps, swipes, scrolling, navigation, and text input are disabled by default, require manual user enablement in Android Settings, skip password fields, and display a floating **"TRINETRA Control Active · STOP"** overlay whenever a session is running.
- **Zero-Trust Ownership & Revocation:** Single-use expiring QR pairing codes bind each phone to one Firebase-authenticated account. Revoking a device or clicking **Logout From All Devices** immediately invalidates tokens and closes live WebSockets.
- **Strict OS Respect:** `FLAG_SECURE` screens, DRM video, lock screens, and biometric prompts are never bypassed.

---

## Workspace Structure

```text
trinetra/
├── web/        # React + TypeScript + Tailwind CSS Web Dashboard + Dockerfile/Nginx
├── server/     # Node.js + Express + TypeScript + ws Signaling & API Server + Dockerfile
├── android/    # Kotlin + Jetpack Compose Android Studio Project (com.trinetra.app)
├── shared/     # Shared TypeScript API, signaling & DataChannel contracts
├── firebase/   # Firestore security rules, indexes & Firebase CLI config
├── infra/      # Coturn STUN/TURN template & Docker Compose setup
└── docs/       # Architecture, Firebase, WebRTC, install, testing & deployment docs
```

---

## Documentation Index

- [Architecture & Protocol Specification](docs/architecture.md)
- [Firebase Configuration Guide](docs/firebase-setup.md)
- [Database Structure (Firestore)](docs/database-schema.md)
- [WebRTC & STUN/TURN Setup](docs/webrtc-coturn.md)
- [Installation Instructions](docs/installation.md)
- [Testing & Physical Device QA Guide](docs/testing-guide.md)
- [Production Deployment Guide](docs/deployment.md)
- Environment Templates: [.env.example](.env.example), [server/.env.example](server/.env.example), [web/.env.example](web/.env.example)
