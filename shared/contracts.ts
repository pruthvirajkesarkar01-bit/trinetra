export type DeviceStatus = 'online' | 'offline' | 'busy';

export type ConnectionQuality = 'excellent' | 'good' | 'fair' | 'poor' | 'unknown';

export interface DeviceSummary {
  id: string;
  ownerId: string;
  name: string;
  manufacturer: string;
  model: string;
  androidVersion: string;
  status: DeviceStatus;
  batteryLevel: number | null;
  isCharging: boolean | null;
  networkType: string | null;
  quality: ConnectionQuality;
  lastSeenAt: string;
  revoked: boolean;
}

export interface PairingCreateResponse {
  pairingId: string;
  qrPayload: string;
  expiresAt: string;
}

export type PairingStatus = 'pending' | 'approved' | 'expired' | 'rejected';

export interface SessionInfo {
  sessionId: string;
  deviceId: string;
  ownerId: string;
  status: 'pending_consent' | 'active' | 'ended';
  startedAt: string;
  expiresAt: string;
  remoteControlEnabled: boolean;
}

export interface IceServerConfig {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export type SignalingMessage =
  | { type: 'ping' }
  | { type: 'pong' }
  | { type: 'sdp_offer'; sessionId: string; sdp: string }
  | { type: 'sdp_answer'; sessionId: string; sdp: string }
  | {
      type: 'ice_candidate';
      sessionId: string;
      candidate: string;
      sdpMid: string | null;
      sdpMLineIndex: number | null;
    }
  | {
      type: 'device_telemetry';
      deviceId: string;
      batteryLevel: number;
      isCharging: boolean;
      networkType: string;
      quality: ConnectionQuality;
    }
  | { type: 'session_ended'; sessionId: string; reason: string }
  | { type: 'emergency_stop'; sessionId: string };

export type RemoteControlCommand =
  | { type: 'tap'; x: number; y: number }
  | { type: 'swipe'; startX: number; startY: number; endX: number; endY: number; durationMs: number }
  | { type: 'scroll'; x: number; y: number; deltaY: number }
  | { type: 'nav_action'; action: 'back' | 'home' | 'recents' | 'notifications' }
  | { type: 'text_input'; text: string }
  | { type: 'launch_app'; packageName: string };
