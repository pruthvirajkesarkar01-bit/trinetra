export type DeviceStatus = 'online' | 'offline' | 'busy';

export type ConnectionQuality = 'excellent' | 'good' | 'fair' | 'poor' | 'unknown';

export interface UserRecord {
  uid: string;
  email: string;
  displayName: string;
  createdAt: string;
  updatedAt: string;
  tokensRevokedAtMs: number;
}

export interface DeviceRecord {
  id: string;
  ownerId: string;
  name: string;
  manufacturer: string;
  model: string;
  androidVersion: string;
  status: DeviceStatus;
  batteryLevel: number | null;
  isCharging: boolean;
  networkType: string;
  quality: ConnectionQuality;
  accessibilityEnabled: boolean;
  lastSeenAt: string;
  createdAt: string;
  revoked: boolean;
  tokenVersion: number;
}

export interface PairingRequestRecord {
  pairingId: string;
  ownerId: string;
  ownerEmail: string;
  nonceHash: string;
  status: 'pending' | 'approved' | 'expired' | 'rejected';
  expiresAtMs: number;
  createdAt: string;
  approvedDeviceId: string | null;
}

export interface ActiveSessionRecord {
  sessionId: string;
  ownerId: string;
  deviceId: string;
  deviceName: string;
  status: 'pending_consent' | 'active' | 'ended';
  startedAt: string;
  expiresAt: string;
  remoteControlEnabled: boolean;
}

export interface SessionHistoryRecord {
  sessionId: string;
  ownerId: string;
  deviceId: string;
  deviceName: string;
  startedAt: string;
  endedAt: string;
  durationSeconds: number;
  endReason: string;
}
