import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { hasFirebaseConfig, verifyFirebaseIdToken } from '../config/firebase.js';
import { verifyDeviceToken, verifyDevUserToken } from '../services/tokenService.js';
import type { TrinetraRepository } from '../store/repository.js';

export interface AuthenticatedUser {
  uid: string;
  email: string;
  displayName?: string;
}

export interface AuthenticatedDevice {
  deviceId: string;
  ownerId: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      device?: AuthenticatedDevice;
    }
  }
}

function extractBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

export function createUserAuthMiddleware(repo: TrinetraRepository) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const token = extractBearer(req);
    if (!token) {
      res.status(401).json({ error: 'Missing Authorization bearer token' });
      return;
    }

    try {
      let uid: string;
      let email: string;
      let displayName: string | undefined;
      let iatSeconds = 0;

      if (hasFirebaseConfig()) {
        const decoded = await verifyFirebaseIdToken(token);
        uid = decoded.uid;
        email = decoded.email ?? '';
        displayName = typeof decoded.name === 'string' ? decoded.name : undefined;
        iatSeconds = decoded.iat ?? 0;
      } else if (env.NODE_ENV !== 'production') {
        const decoded = verifyDevUserToken(token);
        uid = decoded.uid;
        email = decoded.email;
        displayName = decoded.displayName;
        iatSeconds = decoded.iat ?? 0;
      } else {
        res.status(503).json({ error: 'Authentication provider is not configured' });
        return;
      }

      const existing = await repo.getUser(uid);
      if (existing && existing.tokensRevokedAtMs > 0) {
        const issuedAtMs = iatSeconds * 1000;
        if (issuedAtMs < existing.tokensRevokedAtMs) {
          res.status(401).json({ error: 'Session revoked; please sign in again' });
          return;
        }
      }

      req.user = { uid, email, displayName };
      next();
    } catch (err) {
      console.warn('[auth] token verification failed:', err instanceof Error ? err.message : err);
      res.status(401).json({ error: 'Invalid or expired authentication token' });
    }
  };
}

export function createDeviceAuthMiddleware(repo: TrinetraRepository) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const token = extractBearer(req);
    if (!token) {
      res.status(401).json({ error: 'Missing device Authorization token' });
      return;
    }

    try {
      const payload = verifyDeviceToken(token);
      const device = await repo.getDevice(payload.deviceId);
      if (!device || device.revoked || device.tokenVersion !== payload.tokenVersion) {
        res.status(401).json({ error: 'Device authorization revoked' });
        return;
      }

      const owner = await repo.getUser(device.ownerId);
      if (owner && owner.tokensRevokedAtMs > 0 && (payload.iat ?? 0) * 1000 < owner.tokensRevokedAtMs) {
        res.status(401).json({ error: 'Owner revoked all device sessions' });
        return;
      }

      req.device = { deviceId: device.id, ownerId: device.ownerId };
      next();
    } catch {
      res.status(401).json({ error: 'Invalid or expired device token' });
    }
  };
}
