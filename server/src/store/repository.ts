import type { Firestore } from 'firebase-admin/firestore';
import type {
  ActiveSessionRecord,
  DeviceRecord,
  PairingRequestRecord,
  SessionHistoryRecord,
  UserRecord,
} from '../types/domain.js';

export interface TrinetraRepository {
  getUser(uid: string): Promise<UserRecord | null>;
  upsertUser(user: UserRecord): Promise<void>;
  setTokensRevokedAt(uid: string, timestampMs: number): Promise<void>;

  listDevicesByOwner(ownerId: string): Promise<DeviceRecord[]>;
  getDevice(deviceId: string): Promise<DeviceRecord | null>;
  saveDevice(device: DeviceRecord): Promise<void>;
  updateDevice(deviceId: string, patch: Partial<DeviceRecord>): Promise<void>;

  createPairingRequest(req: PairingRequestRecord): Promise<void>;
  getPairingRequest(pairingId: string): Promise<PairingRequestRecord | null>;
  updatePairingRequest(pairingId: string, patch: Partial<PairingRequestRecord>): Promise<void>;

  listActiveSessionsByOwner(ownerId: string): Promise<ActiveSessionRecord[]>;
  getActiveSession(sessionId: string): Promise<ActiveSessionRecord | null>;
  saveActiveSession(session: ActiveSessionRecord): Promise<void>;
  updateActiveSession(sessionId: string, patch: Partial<ActiveSessionRecord>): Promise<void>;
  deleteActiveSession(sessionId: string): Promise<void>;

  addSessionHistory(entry: SessionHistoryRecord): Promise<void>;
  listSessionHistoryByOwner(ownerId: string): Promise<SessionHistoryRecord[]>;
}

export class InMemoryRepository implements TrinetraRepository {
  private users = new Map<string, UserRecord>();
  private devices = new Map<string, DeviceRecord>();
  private pairings = new Map<string, PairingRequestRecord>();
  private activeSessions = new Map<string, ActiveSessionRecord>();
  private history: SessionHistoryRecord[] = [];

  async getUser(uid: string): Promise<UserRecord | null> {
    return this.users.get(uid) ?? null;
  }

  async upsertUser(user: UserRecord): Promise<void> {
    this.users.set(user.uid, { ...user });
  }

  async setTokensRevokedAt(uid: string, timestampMs: number): Promise<void> {
    const existing = this.users.get(uid);
    if (existing) {
      this.users.set(uid, { ...existing, tokensRevokedAtMs: timestampMs, updatedAt: new Date().toISOString() });
    }
  }

  async listDevicesByOwner(ownerId: string): Promise<DeviceRecord[]> {
    return Array.from(this.devices.values()).filter((d) => d.ownerId === ownerId && !d.revoked);
  }

  async getDevice(deviceId: string): Promise<DeviceRecord | null> {
    return this.devices.get(deviceId) ?? null;
  }

  async saveDevice(device: DeviceRecord): Promise<void> {
    this.devices.set(device.id, { ...device });
  }

  async updateDevice(deviceId: string, patch: Partial<DeviceRecord>): Promise<void> {
    const current = this.devices.get(deviceId);
    if (!current) return;
    this.devices.set(deviceId, { ...current, ...patch });
  }

  async createPairingRequest(req: PairingRequestRecord): Promise<void> {
    this.pairings.set(req.pairingId, { ...req });
  }

  async getPairingRequest(pairingId: string): Promise<PairingRequestRecord | null> {
    return this.pairings.get(pairingId) ?? null;
  }

  async updatePairingRequest(
    pairingId: string,
    patch: Partial<PairingRequestRecord>
  ): Promise<void> {
    const current = this.pairings.get(pairingId);
    if (!current) return;
    this.pairings.set(pairingId, { ...current, ...patch });
  }

  async listActiveSessionsByOwner(ownerId: string): Promise<ActiveSessionRecord[]> {
    return Array.from(this.activeSessions.values()).filter((s) => s.ownerId === ownerId);
  }

  async getActiveSession(sessionId: string): Promise<ActiveSessionRecord | null> {
    return this.activeSessions.get(sessionId) ?? null;
  }

  async saveActiveSession(session: ActiveSessionRecord): Promise<void> {
    this.activeSessions.set(session.sessionId, { ...session });
  }

  async updateActiveSession(
    sessionId: string,
    patch: Partial<ActiveSessionRecord>
  ): Promise<void> {
    const current = this.activeSessions.get(sessionId);
    if (!current) return;
    this.activeSessions.set(sessionId, { ...current, ...patch });
  }

  async deleteActiveSession(sessionId: string): Promise<void> {
    this.activeSessions.delete(sessionId);
  }

  async addSessionHistory(entry: SessionHistoryRecord): Promise<void> {
    this.history.unshift({ ...entry });
  }

  async listSessionHistoryByOwner(ownerId: string): Promise<SessionHistoryRecord[]> {
    return this.history.filter((h) => h.ownerId === ownerId);
  }
}

export class FirestoreRepository implements TrinetraRepository {
  constructor(private readonly db: Firestore) {}

  async getUser(uid: string): Promise<UserRecord | null> {
    const snap = await this.db.collection('users').doc(uid).get();
    return snap.exists ? (snap.data() as UserRecord) : null;
  }

  async upsertUser(user: UserRecord): Promise<void> {
    await this.db.collection('users').doc(user.uid).set(user, { merge: true });
  }

  async setTokensRevokedAt(uid: string, timestampMs: number): Promise<void> {
    await this.db
      .collection('users')
      .doc(uid)
      .set({ tokensRevokedAtMs: timestampMs, updatedAt: new Date().toISOString() }, { merge: true });
  }

  async listDevicesByOwner(ownerId: string): Promise<DeviceRecord[]> {
    const snap = await this.db
      .collection('devices')
      .where('ownerId', '==', ownerId)
      .where('revoked', '==', false)
      .get();
    return snap.docs.map((d) => d.data() as DeviceRecord);
  }

  async getDevice(deviceId: string): Promise<DeviceRecord | null> {
    const snap = await this.db.collection('devices').doc(deviceId).get();
    return snap.exists ? (snap.data() as DeviceRecord) : null;
  }

  async saveDevice(device: DeviceRecord): Promise<void> {
    await this.db.collection('devices').doc(device.id).set(device);
  }

  async updateDevice(deviceId: string, patch: Partial<DeviceRecord>): Promise<void> {
    await this.db.collection('devices').doc(deviceId).update(patch);
  }

  async createPairingRequest(req: PairingRequestRecord): Promise<void> {
    await this.db.collection('pairing_requests').doc(req.pairingId).set(req);
  }

  async getPairingRequest(pairingId: string): Promise<PairingRequestRecord | null> {
    const snap = await this.db.collection('pairing_requests').doc(pairingId).get();
    return snap.exists ? (snap.data() as PairingRequestRecord) : null;
  }

  async updatePairingRequest(
    pairingId: string,
    patch: Partial<PairingRequestRecord>
  ): Promise<void> {
    await this.db.collection('pairing_requests').doc(pairingId).update(patch);
  }

  async listActiveSessionsByOwner(ownerId: string): Promise<ActiveSessionRecord[]> {
    const snap = await this.db
      .collection('active_sessions')
      .where('ownerId', '==', ownerId)
      .get();
    return snap.docs.map((d) => d.data() as ActiveSessionRecord);
  }

  async getActiveSession(sessionId: string): Promise<ActiveSessionRecord | null> {
    const snap = await this.db.collection('active_sessions').doc(sessionId).get();
    return snap.exists ? (snap.data() as ActiveSessionRecord) : null;
  }

  async saveActiveSession(session: ActiveSessionRecord): Promise<void> {
    await this.db.collection('active_sessions').doc(session.sessionId).set(session);
  }

  async updateActiveSession(
    sessionId: string,
    patch: Partial<ActiveSessionRecord>
  ): Promise<void> {
    await this.db.collection('active_sessions').doc(sessionId).update(patch);
  }

  async deleteActiveSession(sessionId: string): Promise<void> {
    await this.db.collection('active_sessions').doc(sessionId).delete();
  }

  async addSessionHistory(entry: SessionHistoryRecord): Promise<void> {
    await this.db.collection('session_history').doc(entry.sessionId).set(entry);
  }

  async listSessionHistoryByOwner(ownerId: string): Promise<SessionHistoryRecord[]> {
    const snap = await this.db
      .collection('session_history')
      .where('ownerId', '==', ownerId)
      .get();
    return snap.docs.map((d) => d.data() as SessionHistoryRecord);
  }
}
