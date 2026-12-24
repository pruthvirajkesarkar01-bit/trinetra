import fs from 'node:fs';
import path from 'node:path';
import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { env, hasServiceAccountConfig } from './env.js';

interface AppletConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

function loadAppletConfig(): AppletConfig | null {
  const candidates = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(process.cwd(), '../firebase-applet-config.json'),
  ];
  for (const filePath of candidates) {
    if (fs.existsSync(filePath)) {
      try {
        return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as AppletConfig;
      } catch {
        return null;
      }
    }
  }
  return null;
}

const appletConfig = loadAppletConfig();
let firebaseApp: App | null = null;

export function hasFirebaseConfig(): boolean {
  if (env.NODE_ENV === 'test' && !hasServiceAccountConfig()) {
    return false;
  }
  return hasServiceAccountConfig() || Boolean(appletConfig?.projectId && env.IS_CLOUD_RUN);
}

export function getFirebaseApp(): App | null {
  if (!hasFirebaseConfig()) return null;
  if (firebaseApp) return firebaseApp;

  if (getApps().length > 0) {
    firebaseApp = getApps()[0] ?? null;
    return firebaseApp;
  }

  if (hasServiceAccountConfig()) {
    firebaseApp = initializeApp({
      credential: cert({
        projectId: env.FIREBASE_PROJECT_ID,
        clientEmail: env.FIREBASE_CLIENT_EMAIL,
        privateKey: env.FIREBASE_PRIVATE_KEY,
      }),
    });
    return firebaseApp;
  }

  const projectId = env.FIREBASE_PROJECT_ID ?? appletConfig?.projectId;
  if (!projectId) return null;

  firebaseApp = initializeApp({ projectId });
  return firebaseApp;
}

export function getFirestoreDb(): Firestore | null {
  const app = getFirebaseApp();
  if (!app) return null;
  const dbId = appletConfig?.firestoreDatabaseId;
  return dbId ? getFirestore(app, dbId) : getFirestore(app);
}

export async function verifyFirebaseIdToken(idToken: string): Promise<DecodedIdToken> {
  const app = getFirebaseApp();
  if (!app) {
    throw new Error('Firebase Admin is not configured');
  }
  return getAuth(app).verifyIdToken(idToken);
}

export async function revokeFirebaseUserTokens(uid: string): Promise<void> {
  const app = getFirebaseApp();
  if (!app) return;
  try {
    await getAuth(app).revokeRefreshTokens(uid);
  } catch (err) {
    console.warn('[firebase] revokeRefreshTokens fallback to Firestore revocation timestamp:', err);
  }
}
