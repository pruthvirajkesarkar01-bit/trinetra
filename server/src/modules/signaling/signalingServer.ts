import type http from 'node:http';
import { URL } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import { z } from 'zod';
import { generateEphemeralIceServers } from '../../services/iceConfigService.js';
import { verifyDeviceToken, verifySessionToken } from '../../services/tokenService.js';
import type { TrinetraRepository } from '../../store/repository.js';
import type { SignalingControlBus } from './controlBus.js';

interface DeviceClient {
  kind: 'android';
  deviceId: string;
  ownerId: string;
  socket: WebSocket;
}

interface WebClient {
  kind: 'web';
  sessionId: string;
  deviceId: string;
  ownerId: string;
  socket: WebSocket;
}

type ConnectedClient = DeviceClient | WebClient;

const incomingMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ping') }),
  z.object({ type: z.literal('session_request'), sessionId: z.string().min(1) }),
  z.object({
    type: z.literal('consent_granted'),
    sessionId: z.string().min(1),
    width: z.number().int().positive().optional(),
    height: z.number().int().positive().optional(),
  }),
  z.object({
    type: z.literal('consent_declined'),
    sessionId: z.string().min(1),
    reason: z.string().max(120).optional(),
  }),
  z.object({ type: z.literal('sdp_offer'), sessionId: z.string().min(1), sdp: z.string().min(1) }),
  z.object({ type: z.literal('sdp_answer'), sessionId: z.string().min(1), sdp: z.string().min(1) }),
  z.object({
    type: z.literal('ice_candidate'),
    sessionId: z.string().min(1),
    candidate: z.string().min(1),
    sdpMid: z.string().nullable().optional(),
    sdpMLineIndex: z.number().int().nullable().optional(),
  }),
  z.object({
    type: z.literal('quality_profile'),
    sessionId: z.string().min(1),
    quality: z.enum(['auto', '1080p', '720p', '480p']),
  }),
  z.object({
    type: z.literal('device_telemetry'),
    batteryLevel: z.number().int().min(0).max(100).nullable().optional(),
    isCharging: z.boolean().default(false),
    networkType: z.string().min(1).max(60),
    quality: z.enum(['excellent', 'good', 'fair', 'poor', 'unknown']).default('good'),
    accessibilityEnabled: z.boolean().default(false),
  }),
  z.object({
    type: z.literal('session_end'),
    sessionId: z.string().min(1),
    reason: z.string().max(120).optional(),
  }),
  z.object({
    type: z.literal('emergency_stop'),
    sessionId: z.string().min(1),
  }),
]);

function safeSend(socket: WebSocket | undefined, payload: unknown) {
  if (!socket || socket.readyState !== WebSocket.OPEN) return;
  socket.send(JSON.stringify(payload));
}

export function attachSignalingServer(
  server: http.Server,
  repo: TrinetraRepository,
  controlBus?: SignalingControlBus
) {
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 128 * 1024 });

  const deviceSockets = new Map<string, DeviceClient>();
  const webSocketsBySession = new Map<string, WebClient>();

  controlBus?.on('device_revoked', (deviceId: string) => {
    const dev = deviceSockets.get(deviceId);
    if (dev) {
      safeSend(dev.socket, { type: 'error', message: 'Device revoked by owner' });
      dev.socket.close(4003, 'Device revoked');
      deviceSockets.delete(deviceId);
    }
    for (const [sid, web] of webSocketsBySession.entries()) {
      if (web.deviceId === deviceId) {
        safeSend(web.socket, { type: 'session_end', sessionId: sid, reason: 'Device revoked' });
        web.socket.close(4003, 'Device revoked');
        webSocketsBySession.delete(sid);
      }
    }
  });

  controlBus?.on('user_logout_all', (uid: string) => {
    for (const [did, dev] of deviceSockets.entries()) {
      if (dev.ownerId === uid) {
        dev.socket.close(4003, 'Owner logged out from all devices');
        deviceSockets.delete(did);
      }
    }
    for (const [sid, web] of webSocketsBySession.entries()) {
      if (web.ownerId === uid) {
        web.socket.close(4003, 'Owner logged out from all devices');
        webSocketsBySession.delete(sid);
      }
    }
  });

  controlBus?.on('session_ended', ({ sessionId, reason }: { sessionId: string; reason: string }) => {
    const web = webSocketsBySession.get(sessionId);
    if (web) {
      safeSend(web.socket, { type: 'session_end', sessionId, reason });
      const dev = deviceSockets.get(web.deviceId);
      safeSend(dev?.socket, { type: 'session_end', sessionId, reason });
      web.socket.close(1000, reason);
      webSocketsBySession.delete(sessionId);
    }
  });

  async function authenticateConnection(req: http.IncomingMessage): Promise<ConnectedClient | null> {
    const reqUrl = new URL(req.url ?? '/ws', 'http://localhost');
    const token =
      reqUrl.searchParams.get('token') ??
      (req.headers.authorization?.startsWith('Bearer ')
        ? req.headers.authorization.slice('Bearer '.length).trim()
        : null);
    const role = reqUrl.searchParams.get('role');

    if (!token) return null;

    if (role === 'android') {
      try {
        const payload = verifyDeviceToken(token);
        const device = await repo.getDevice(payload.deviceId);
        if (!device || device.revoked || device.tokenVersion !== payload.tokenVersion) {
          return null;
        }
        return {
          kind: 'android',
          deviceId: device.id,
          ownerId: device.ownerId,
          socket: null as unknown as WebSocket,
        };
      } catch {
        return null;
      }
    }

    if (role === 'web') {
      try {
        const payload = verifySessionToken(token);
        const session = await repo.getActiveSession(payload.sessionId);
        if (!session || session.ownerId !== payload.ownerId || session.deviceId !== payload.deviceId) {
          return null;
        }
        return {
          kind: 'web',
          sessionId: session.sessionId,
          deviceId: session.deviceId,
          ownerId: session.ownerId,
          socket: null as unknown as WebSocket,
        };
      } catch {
        return null;
      }
    }

    return null;
  }

  wss.on('connection', async (socket, req) => {
    const client = await authenticateConnection(req);
    if (!client) {
      socket.close(4001, 'Unauthorized signaling token');
      return;
    }

    client.socket = socket;

    if (client.kind === 'android') {
      deviceSockets.get(client.deviceId)?.socket.close(4002, 'Replaced by newer connection');
      deviceSockets.set(client.deviceId, client);
      await repo.updateDevice(client.deviceId, {
        status: 'online',
        lastSeenAt: new Date().toISOString(),
      });
      safeSend(socket, { type: 'connected', role: 'android', deviceId: client.deviceId });
    } else {
      webSocketsBySession.get(client.sessionId)?.socket.close(4002, 'Replaced by newer viewer');
      webSocketsBySession.set(client.sessionId, client);
      safeSend(socket, {
        type: 'connected',
        role: 'web',
        sessionId: client.sessionId,
        deviceOnline: deviceSockets.has(client.deviceId),
      });
    }

    socket.on('message', async (raw) => {
      let json: unknown;
      try {
        json = JSON.parse(raw.toString());
      } catch {
        safeSend(socket, { type: 'error', message: 'Invalid JSON frame' });
        return;
      }

      const parsed = incomingMessageSchema.safeParse(json);
      if (!parsed.success) {
        safeSend(socket, { type: 'error', message: 'Malformed signaling message' });
        return;
      }

      const msg = parsed.data;
      if (msg.type === 'ping') {
        safeSend(socket, { type: 'pong' });
        return;
      }

      if (msg.type === 'device_telemetry') {
        if (client.kind !== 'android') return;
        await repo.updateDevice(client.deviceId, {
          batteryLevel: msg.batteryLevel ?? null,
          isCharging: msg.isCharging,
          networkType: msg.networkType,
          quality: msg.quality,
          accessibilityEnabled: msg.accessibilityEnabled,
          lastSeenAt: new Date().toISOString(),
        });
        for (const webClient of webSocketsBySession.values()) {
          if (webClient.deviceId === client.deviceId && webClient.ownerId === client.ownerId) {
            safeSend(webClient.socket, { ...msg, deviceId: client.deviceId });
          }
        }
        return;
      }

      const session = await repo.getActiveSession(msg.sessionId);
      if (!session || session.ownerId !== client.ownerId || session.deviceId !== client.deviceId) {
        safeSend(socket, { type: 'error', message: 'Unauthorized or inactive session' });
        return;
      }

      const targetDevice = deviceSockets.get(session.deviceId);
      const targetWeb = webSocketsBySession.get(session.sessionId);

      switch (msg.type) {
        case 'session_request': {
          if (client.kind !== 'web') return;
          if (!targetDevice) {
            safeSend(socket, { type: 'device_unavailable', sessionId: session.sessionId });
            return;
          }
          safeSend(targetDevice.socket, {
            type: 'session_request',
            sessionId: session.sessionId,
            iceServers: generateEphemeralIceServers(`${session.deviceId}:${session.sessionId}`),
          });
          break;
        }
        case 'consent_granted': {
          if (client.kind !== 'android') return;
          await repo.updateActiveSession(session.sessionId, { status: 'active' });
          safeSend(targetWeb?.socket, msg);
          break;
        }
        case 'consent_declined': {
          if (client.kind !== 'android') return;
          await repo.deleteActiveSession(session.sessionId);
          await repo.updateDevice(session.deviceId, { status: 'online' });
          safeSend(targetWeb?.socket, msg);
          break;
        }
        case 'sdp_offer':
        case 'sdp_answer':
        case 'ice_candidate': {
          const recipient = client.kind === 'web' ? targetDevice?.socket : targetWeb?.socket;
          safeSend(recipient, msg);
          break;
        }
        case 'quality_profile': {
          if (client.kind !== 'web') return;
          safeSend(targetDevice?.socket, msg);
          break;
        }
        case 'session_end':
        case 'emergency_stop': {
          const endedAt = new Date().toISOString();
          await repo.deleteActiveSession(session.sessionId);
          await repo.updateDevice(session.deviceId, { status: 'online', lastSeenAt: endedAt });
          await repo.addSessionHistory({
            sessionId: session.sessionId,
            ownerId: session.ownerId,
            deviceId: session.deviceId,
            deviceName: session.deviceName,
            startedAt: session.startedAt,
            endedAt,
            durationSeconds: Math.max(
              0,
              Math.round((Date.parse(endedAt) - Date.parse(session.startedAt)) / 1000)
            ),
            endReason:
              msg.type === 'emergency_stop'
                ? 'Emergency stop triggered'
                : msg.reason ?? 'Session ended',
          });
          safeSend(targetDevice?.socket, msg);
          safeSend(targetWeb?.socket, msg);
          break;
        }
      }
    });

    socket.on('close', async () => {
      if (client.kind === 'android') {
        if (deviceSockets.get(client.deviceId)?.socket === socket) {
          deviceSockets.delete(client.deviceId);
          await repo.updateDevice(client.deviceId, {
            status: 'offline',
            lastSeenAt: new Date().toISOString(),
          });
        }
      } else if (webSocketsBySession.get(client.sessionId)?.socket === socket) {
        webSocketsBySession.delete(client.sessionId);
      }
    });
  });

  return wss;
}
