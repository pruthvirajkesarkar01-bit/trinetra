import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import {
  createDeviceAuthMiddleware,
  createUserAuthMiddleware,
} from '../../middleware/auth.js';
import { signDeviceToken } from '../../services/tokenService.js';
import type { TrinetraRepository } from '../../store/repository.js';
import type { DeviceRecord } from '../../types/domain.js';
import type { SignalingControlBus } from '../signaling/controlBus.js';

const registerDeviceSchema = z.object({
  name: z.string().min(1).max(80),
  manufacturer: z.string().min(1).max(60),
  model: z.string().min(1).max(80),
  androidVersion: z.string().min(1).max(40),
  accessibilityEnabled: z.boolean().default(false),
});

const renameDeviceSchema = z.object({
  name: z.string().min(1).max(80),
});

const heartbeatSchema = z.object({
  status: z.enum(['online', 'offline', 'busy']).default('online'),
  batteryLevel: z.number().int().min(0).max(100).nullable().optional(),
  isCharging: z.boolean().default(false),
  networkType: z.string().min(1).max(50).default('Unknown'),
  quality: z.enum(['excellent', 'good', 'fair', 'poor', 'unknown']).default('good'),
  accessibilityEnabled: z.boolean().default(false),
});

export function createDevicesRouter(repo: TrinetraRepository, controlBus?: SignalingControlBus) {
  const router = Router();
  const requireUser = createUserAuthMiddleware(repo);
  const requireDevice = createDeviceAuthMiddleware(repo);

  router.get('/', requireUser, async (req, res) => {
    const devices = await repo.listDevicesByOwner(req.user!.uid);
    res.json({ devices });
  });

  router.post('/register', requireUser, async (req, res) => {
    const parsed = registerDeviceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid device payload', details: parsed.error.flatten() });
      return;
    }

    const now = new Date().toISOString();
    const deviceId = `dev_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    const device: DeviceRecord = {
      id: deviceId,
      ownerId: req.user!.uid,
      name: parsed.data.name.trim(),
      manufacturer: parsed.data.manufacturer.trim(),
      model: parsed.data.model.trim(),
      androidVersion: parsed.data.androidVersion.trim(),
      status: 'online',
      batteryLevel: null,
      isCharging: false,
      networkType: 'Unknown',
      quality: 'good',
      accessibilityEnabled: parsed.data.accessibilityEnabled,
      lastSeenAt: now,
      createdAt: now,
      revoked: false,
      tokenVersion: 1,
    };

    await repo.saveDevice(device);
    const deviceToken = signDeviceToken({
      deviceId: device.id,
      ownerId: device.ownerId,
      tokenVersion: device.tokenVersion,
    });

    res.status(201).json({ device, deviceToken });
  });

  router.patch('/:deviceId', requireUser, async (req, res) => {
    const parsed = renameDeviceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid name payload' });
      return;
    }

    const device = await repo.getDevice(String(req.params.deviceId));
    if (!device || device.revoked) {
      res.status(404).json({ error: 'Device not found' });
      return;
    }
    if (device.ownerId !== req.user!.uid) {
      res.status(403).json({ error: 'Forbidden: device belongs to another user' });
      return;
    }

    const updatedName = parsed.data.name.trim();
    await repo.updateDevice(device.id, { name: updatedName });
    res.json({ device: { ...device, name: updatedName } });
  });

  router.delete('/:deviceId', requireUser, async (req, res) => {
    const device = await repo.getDevice(String(req.params.deviceId));
    if (!device || device.revoked) {
      res.status(404).json({ error: 'Device not found' });
      return;
    }
    if (device.ownerId !== req.user!.uid) {
      res.status(403).json({ error: 'Forbidden: device belongs to another user' });
      return;
    }

    await repo.updateDevice(device.id, {
      revoked: true,
      status: 'offline',
      tokenVersion: device.tokenVersion + 1,
    });

    const active = await repo.listActiveSessionsByOwner(req.user!.uid);
    const endedAt = new Date().toISOString();
    await Promise.all(
      active
        .filter((s) => s.deviceId === device.id)
        .map(async (session) => {
          await repo.deleteActiveSession(session.sessionId);
          await repo.addSessionHistory({
            sessionId: session.sessionId,
            ownerId: req.user!.uid,
            deviceId: device.id,
            deviceName: device.name,
            startedAt: session.startedAt,
            endedAt,
            durationSeconds: Math.max(
              0,
              Math.round((Date.parse(endedAt) - Date.parse(session.startedAt)) / 1000)
            ),
            endReason: 'Device revoked by owner',
          });
        })
    );

    controlBus?.notifyDeviceRevoked(device.id);
    res.json({ ok: true, deviceId: device.id });
  });

  router.post('/heartbeat', requireDevice, async (req, res) => {
    const parsed = heartbeatSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid telemetry payload' });
      return;
    }

    const now = new Date().toISOString();
    await repo.updateDevice(req.device!.deviceId, {
      status: parsed.data.status,
      batteryLevel: parsed.data.batteryLevel ?? null,
      isCharging: parsed.data.isCharging,
      networkType: parsed.data.networkType,
      quality: parsed.data.quality,
      accessibilityEnabled: parsed.data.accessibilityEnabled,
      lastSeenAt: now,
    });

    res.json({ ok: true, lastSeenAt: now });
  });

  return router;
}
