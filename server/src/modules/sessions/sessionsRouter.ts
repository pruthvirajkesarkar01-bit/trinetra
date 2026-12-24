import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import {
  createDeviceAuthMiddleware,
  createUserAuthMiddleware,
} from '../../middleware/auth.js';
import { generateEphemeralIceServers } from '../../services/iceConfigService.js';
import { signSessionToken } from '../../services/tokenService.js';
import type { TrinetraRepository } from '../../store/repository.js';
import type { ActiveSessionRecord } from '../../types/domain.js';
import type { SignalingControlBus } from '../signaling/controlBus.js';

const startSessionSchema = z.object({
  deviceId: z.string().min(1),
});

const endSessionSchema = z.object({
  reason: z.string().min(1).max(120).optional(),
});

export function createSessionsRouter(repo: TrinetraRepository, controlBus?: SignalingControlBus) {
  const router = Router();
  const requireUser = createUserAuthMiddleware(repo);
  const requireDevice = createDeviceAuthMiddleware(repo);

  router.get('/active', requireUser, async (req, res) => {
    const sessions = await repo.listActiveSessionsByOwner(req.user!.uid);
    res.json({ sessions });
  });

  router.get('/history', requireUser, async (req, res) => {
    const history = await repo.listSessionHistoryByOwner(req.user!.uid);
    res.json({ history });
  });

  router.get('/:sessionId/ice-servers', requireUser, async (req, res) => {
    const session = await repo.getActiveSession(String(req.params.sessionId));
    if (!session) {
      res.status(404).json({ error: 'Active session not found' });
      return;
    }
    if (session.ownerId !== req.user!.uid) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    const iceServers = generateEphemeralIceServers(`${req.user!.uid}:${session.sessionId}`);
    res.json({ iceServers });
  });

  router.get('/device/:sessionId/ice-servers', requireDevice, async (req, res) => {
    const session = await repo.getActiveSession(String(req.params.sessionId));
    if (!session || session.deviceId !== req.device!.deviceId) {
      res.status(404).json({ error: 'Active session not found for device' });
      return;
    }
    const iceServers = generateEphemeralIceServers(`${req.device!.deviceId}:${session.sessionId}`);
    res.json({ iceServers });
  });

  router.post('/start', requireUser, async (req, res) => {
    const parsed = startSessionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid deviceId' });
      return;
    }

    const device = await repo.getDevice(parsed.data.deviceId);
    if (!device || device.revoked) {
      res.status(404).json({ error: 'Device not found' });
      return;
    }
    if (device.ownerId !== req.user!.uid) {
      res.status(403).json({ error: 'Forbidden: device belongs to another user' });
      return;
    }
    if (device.status === 'offline') {
      res.status(409).json({ error: 'Device is currently offline' });
      return;
    }

    const nowMs = Date.now();
    const sessionId = `sess_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    const session: ActiveSessionRecord = {
      sessionId,
      ownerId: req.user!.uid,
      deviceId: device.id,
      deviceName: device.name,
      status: 'pending_consent',
      startedAt: new Date(nowMs).toISOString(),
      expiresAt: new Date(nowMs + 30 * 60 * 1000).toISOString(),
      remoteControlEnabled: device.accessibilityEnabled,
    };

    await repo.saveActiveSession(session);
    await repo.updateDevice(device.id, { status: 'busy' });

    const sessionToken = signSessionToken({
      sessionId: session.sessionId,
      deviceId: device.id,
      ownerId: req.user!.uid,
      role: 'web',
    });

    res.status(201).json({
      session,
      sessionToken,
      iceServers: generateEphemeralIceServers(`${req.user!.uid}:${session.sessionId}`),
    });
  });

  router.post('/:sessionId/end', requireUser, async (req, res) => {
    const parsed = endSessionSchema.safeParse(req.body ?? {});
    const reason = parsed.success ? parsed.data.reason ?? 'Ended by operator' : 'Ended by operator';

    const session = await repo.getActiveSession(String(req.params.sessionId));
    if (!session) {
      res.status(404).json({ error: 'Active session not found' });
      return;
    }
    if (session.ownerId !== req.user!.uid) {
      res.status(403).json({ error: 'Forbidden: session belongs to another user' });
      return;
    }

    const endedAt = new Date().toISOString();
    await repo.deleteActiveSession(session.sessionId);
    await repo.updateDevice(session.deviceId, { status: 'online', lastSeenAt: endedAt });
    await repo.addSessionHistory({
      sessionId: session.sessionId,
      ownerId: req.user!.uid,
      deviceId: session.deviceId,
      deviceName: session.deviceName,
      startedAt: session.startedAt,
      endedAt,
      durationSeconds: Math.max(
        0,
        Math.round((Date.parse(endedAt) - Date.parse(session.startedAt)) / 1000)
      ),
      endReason: reason,
    });

    controlBus?.notifySessionEnded(session.sessionId, reason);
    res.json({ ok: true, sessionId: session.sessionId });
  });

  return router;
}
