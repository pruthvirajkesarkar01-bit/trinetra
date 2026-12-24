import crypto from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

let activeSigningSecret = env.JWT_SECRET;

export async function initializeSigningSecret(db: Firestore | null): Promise<void> {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 16) {
    activeSigningSecret = process.env.JWT_SECRET;
    return;
  }
  if (!db) return;

  try {
    const ref = db.collection('_server_internal').doc('jwt_signing');
    const snap = await ref.get();
    const existing = snap.data()?.secret as string | undefined;
    if (existing && existing.length >= 32) {
      activeSigningSecret = existing;
      return;
    }
    const generated = crypto.randomBytes(48).toString('hex');
    await ref.create({ secret: generated, createdAt: new Date().toISOString() }).catch(() => undefined);
    const reread = await ref.get();
    const persisted = reread.data()?.secret as string | undefined;
    activeSigningSecret = persisted && persisted.length >= 32 ? persisted : generated;
  } catch {
    // Keep process secret fallback if Firestore key doc is unavailable
  }
}

export interface DeviceTokenPayload {
  kind: 'device';
  deviceId: string;
  ownerId: string;
  tokenVersion: number;
  iat?: number;
}

export interface SessionTokenPayload {
  kind: 'session';
  sessionId: string;
  deviceId: string;
  ownerId: string;
  role: 'web' | 'android';
  iat?: number;
}

export interface DevUserTokenPayload {
  kind: 'dev_user';
  uid: string;
  email: string;
  displayName?: string;
  iat?: number;
}

export function signDeviceToken(payload: Omit<DeviceTokenPayload, 'kind' | 'iat'>): string {
  return jwt.sign({ ...payload, kind: 'device' }, activeSigningSecret, {
    expiresIn: '30d',
    issuer: 'trinetra-server',
  });
}

export function verifyDeviceToken(token: string): DeviceTokenPayload {
  const decoded = jwt.verify(token, activeSigningSecret, { issuer: 'trinetra-server' });
  if (typeof decoded !== 'object' || decoded === null || decoded.kind !== 'device') {
    throw new Error('Invalid device token');
  }
  return decoded as DeviceTokenPayload;
}

export function signSessionToken(payload: Omit<SessionTokenPayload, 'kind' | 'iat'>): string {
  return jwt.sign({ ...payload, kind: 'session' }, activeSigningSecret, {
    expiresIn: '30m',
    issuer: 'trinetra-server',
  });
}

export function verifySessionToken(token: string): SessionTokenPayload {
  const decoded = jwt.verify(token, activeSigningSecret, { issuer: 'trinetra-server' });
  if (typeof decoded !== 'object' || decoded === null || decoded.kind !== 'session') {
    throw new Error('Invalid session token');
  }
  return decoded as SessionTokenPayload;
}

export function signDevUserToken(payload: Omit<DevUserTokenPayload, 'kind' | 'iat'>): string {
  return jwt.sign({ ...payload, kind: 'dev_user' }, activeSigningSecret, {
    expiresIn: '2h',
    issuer: 'trinetra-server',
  });
}

export function verifyDevUserToken(token: string): DevUserTokenPayload {
  const decoded = jwt.verify(token, activeSigningSecret, { issuer: 'trinetra-server' });
  if (typeof decoded !== 'object' || decoded === null || decoded.kind !== 'dev_user') {
    throw new Error('Invalid user token');
  }
  return decoded as DevUserTokenPayload;
}
