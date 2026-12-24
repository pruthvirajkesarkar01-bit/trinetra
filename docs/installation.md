# TRINETRA Installation & Local Development Guide

## Prerequisites
- Node.js 22+ and npm 10+
- JDK 17 or 21
- Android Studio (Koala / Ladybug+) with Android SDK 35 (`compileSdk = 35`, `minSdk = 26`)

## 1. Backend Setup (`server/`)
```bash
cd server
cp .env.example .env
# Fill in Firebase Admin credentials & JWT_SECRET (or leave Firebase empty for local dev JWT mode)
npm install
npm run dev
```
The API & WebSocket server listens on `http://localhost:4000` (`/health`, `/api/*`, `/ws`).

## 2. Web Dashboard Setup (`web/`)
```bash
cd web
cp .env.example .env
npm install
npm run dev
```
Open `http://localhost:5173`.

## 3. Android Application Setup (`android/`)
1. Open `android/` in Android Studio (or build from CLI).
2. Connect a physical Android device with USB Debugging enabled (or start an Android 14/15 emulator).
3. Build and install:
   ```bash
   cd android
   ./gradlew assembleDebug
   adb install -r app/build/outputs/apk/debug/app-debug.apk
   ```
4. If testing against a local backend on your laptop over USB:
   ```bash
   adb reverse tcp:4000 tcp:4000
   ```
   Then set the Server URL in TRINETRA's Pairing screen to `http://localhost:4000` (or your LAN/HTTPS backend URL when on separate networks).
