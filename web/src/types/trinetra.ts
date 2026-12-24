export type DeviceStatus = 'online' | 'offline' | 'busy';

export type ConnectionQuality = 'excellent' | 'good' | 'fair' | 'poor' | 'unknown';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  sessionTimeoutMinutes: number;
  requireScreenshotConsent: boolean;
}

export interface ManagedDevice {
  id: string;
  name: string;
  manufacturer: string;
  model: string;
  androidVersion: string;
  status: DeviceStatus;
  batteryLevel: number | null;
  isCharging: boolean;
  networkType: string;
  quality: ConnectionQuality;
  lastSeenAt: string;
  accessibilityEnabled: boolean;
  revoked: boolean;
}

export interface ActiveSession {
  sessionId: string;
  deviceId: string;
  deviceName: string;
  sessionToken?: string;
  iceServers?: RTCIceServer[];
  startedAt: string;
  expiresAt: string;
  qualityMode: 'auto' | '1080p' | '720p' | '480p';
  latencyMs: number;
  bitrateKbps: number;
  fps: number;
  remoteControlEnabled: boolean;
  status: 'connecting' | 'connected' | 'reconnecting' | 'disconnected';
}

export interface SessionHistoryEntry {
  sessionId: string;
  deviceId: string;
  deviceName: string;
  startedAt: string;
  endedAt: string;
  durationLabel: string;
  endReason: string;
}

export interface PairingRequestState {
  pairingId: string;
  qrPayload: string;
  expiresAt: number;
  status: 'pending' | 'scanned' | 'approved' | 'expired';
  approvedDeviceName?: string;
}

export interface ControlLogEntry {
  id: string;
  timestamp: string;
  command: string;
  detail: string;
}
