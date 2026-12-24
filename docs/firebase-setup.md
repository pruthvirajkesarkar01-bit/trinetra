# Firebase Configuration Guide (TRINETRA)

## 1. Create a Firebase Project
1. Go to the Firebase Console and create a new project (e.g., `trinetra-prod`).
2. Enable **Authentication** -> **Sign-in method** -> **Email/Password**.
3. Create a **Cloud Firestore** database in production mode.

## 2. Web Client Credentials (`web/.env`)
1. In Firebase Console -> **Project Settings** -> **Your apps**, register a **Web app**.
2. Copy the config values into `web/.env`:
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_APP_ID`

## 3. Backend Admin SDK Credentials (`server/.env`)
1. In Firebase Console -> **Project Settings** -> **Service accounts**, click **Generate new private key**.
2. Never commit the JSON file or place these keys in `web/` or `android/`.
3. Populate `server/.env`:
   - `FIREBASE_PROJECT_ID`
   - `FIREBASE_CLIENT_EMAIL`
   - `FIREBASE_PRIVATE_KEY` (keep `\n` line breaks escaped inside double quotes)

## 4. Deploy Firestore Security Rules & Indexes
```bash
cd firebase
firebase login
firebase use <your-project-id>
firebase deploy --only firestore:rules,firestore:indexes
```
