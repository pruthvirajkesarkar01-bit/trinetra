import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { env } from './config/env.js';
import { getFirestoreDb, hasFirebaseConfig } from './config/firebase.js';
import { createAuthRouter } from './modules/auth/authRouter.js';
import { createDevicesRouter } from './modules/devices/devicesRouter.js';
import { createPairingRouter } from './modules/pairing/pairingRouter.js';
import { createSessionsRouter } from './modules/sessions/sessionsRouter.js';
import { SignalingControlBus } from './modules/signaling/controlBus.js';
import {
  FirestoreRepository,
  InMemoryRepository,
  type TrinetraRepository,
} from './store/repository.js';

export function createDefaultRepository(): TrinetraRepository {
  const db = getFirestoreDb();
  return db ? new FirestoreRepository(db) : new InMemoryRepository();
}

function resolveWebDistDir(): string | null {
  const candidates = [
    path.resolve(process.cwd(), 'web/dist'),
    path.resolve(process.cwd(), '../web/dist'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'index.html'))) {
      return dir;
    }
  }
  return null;
}

function resolveDownloadsDir(): string | null {
  const candidates = [
    path.resolve(process.cwd(), 'server/downloads'),
    path.resolve(process.cwd(), 'downloads'),
    path.resolve(process.cwd(), '../server/downloads'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(dir)) {
      return dir;
    }
  }
  return null;
}

export function createApp(
  repository: TrinetraRepository = createDefaultRepository(),
  controlBus: SignalingControlBus = new SignalingControlBus()
) {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", 'https://apis.google.com', 'https://*.firebaseapp.com'],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          imgSrc: ["'self'", 'data:', 'https://*.googleusercontent.com'],
          frameSrc: ["'self'", 'https://*.firebaseapp.com', 'https://accounts.google.com'],
          connectSrc: [
            "'self'",
            'wss:',
            'ws:',
            'https://*.googleapis.com',
            'https://*.firebaseio.com',
            'https://*.firebaseapp.com',
          ],
        },
      },
    })
  );

  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(',').map((origin) => origin.trim()),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '256kb' }));
  app.use(
    rateLimit({
      windowMs: 60 * 1000,
      max: 180,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: 'Too many requests. Please slow down and try again.' },
    })
  );

  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'trinetra-server',
      firebaseConfigured: hasFirebaseConfig(),
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', createAuthRouter(repository, controlBus));
  app.use('/api/devices', createDevicesRouter(repository, controlBus));
  app.use('/api/pairing', createPairingRouter(repository));
  app.use('/api/sessions', createSessionsRouter(repository, controlBus));

  const apkAliases: Record<string, string> = {
    'trinetra-arm64-v8a.apk': 'app-arm64-v8a-release.apk',
    'app-arm64-v8a-release.apk': 'app-arm64-v8a-release.apk',
    'trinetra-armeabi-v7a.apk': 'app-armeabi-v7a-release.apk',
    'app-armeabi-v7a-release.apk': 'app-armeabi-v7a-release.apk',
  };

  app.get('/downloads/:filename', (req, res) => {
    const requested = req.params.filename;
    const targetFile = apkAliases[requested];
    const downloadsDir = resolveDownloadsDir();
    if (!targetFile || !downloadsDir) {
      res.status(404).json({ error: 'APK artifact not found' });
      return;
    }
    const filePath = path.join(downloadsDir, targetFile);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'APK file not available on server' });
      return;
    }
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', `attachment; filename="${requested}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.sendFile(filePath);
  });

  const webDist = resolveWebDistDir();
  if (webDist && env.NODE_ENV !== 'test') {
    app.use(express.static(webDist));
    app.get('*', (req, res, next) => {
      if (
        req.path.startsWith('/api/') ||
        req.path.startsWith('/downloads/') ||
        req.path.startsWith('/ws') ||
        req.path === '/health'
      ) {
        next();
        return;
      }
      res.sendFile(path.join(webDist, 'index.html'));
    });
  }

  return app;
}
