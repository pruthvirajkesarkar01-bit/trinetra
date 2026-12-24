# TRINETRA Production Deployment Guide

## 1. Environment Variables
- Configure `server/.env` from [server/.env.example](../server/.env.example) with:
  - `NODE_ENV=production`
  - Strong `JWT_SECRET` (32+ random characters)
  - Firebase Admin service account credentials (`FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`)
  - `CORS_ORIGIN` set strictly to your production frontend origin (`https://app.yourdomain.com`)
  - `TURN_URL` and `TURN_SHARED_SECRET` matching your `coturn` deployment
- Configure `web/.env` from [web/.env.example](../web/.env.example) with `https://` API URL, `wss://` signaling URL, and public Firebase Web app keys.

## 2. Containerized Deployment (Docker Compose / Cloud Run / VPS)
Build and launch `server` and `web` behind a TLS-terminating reverse proxy (Caddy, Nginx, Cloudflare, or Cloud Run):
```bash
cd infra
docker compose up -d --build
```
Ensure WebSocket upgrade headers (`Upgrade`, `Connection`) and TLS (`https://` / `wss://`) are enabled on your reverse proxy for `/ws`.

## 3. Android Release Build
1. Create a release upload keystore (`keytool -genkeypair ...`).
2. Configure signing in `android/app/build.gradle.kts` (`signingConfigs.release`) and set `DEFAULT_API_BASE_URL` to your `https://api.yourdomain.com` endpoint.
3. Build the signed release APK/AAB:
   ```bash
   cd android
   ./gradlew bundleRelease
   ```
   ProGuard keep rules for WebRTC and OkHttp are configured in [proguard-rules.pro](../android/app/proguard-rules.pro).

## 4. Security Checklist Before Launch
- HTTPS/WSS enforced everywhere (no cleartext `http://` or `ws://` in production).
- `firebase/firestore.rules` deployed and verified.
- `coturn` TLS (`5349`) and private-IP peer blocking enabled per [turnserver.conf.example](../infra/coturn/turnserver.conf.example).
