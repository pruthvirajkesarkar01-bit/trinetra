import crypto from 'node:crypto';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { createUserAuthMiddleware } from '../../middleware/auth.js';
import { signDeviceToken } from '../../services/tokenService.js';
import type { TrinetraRepository } from '../../store/repository.js';
import type { DeviceRecord, PairingRequestRecord } from '../../types/domain.js';

const inspectSchema = z.object({
  pairingId: z.string().min(4).max(64),
  nonce: z.string().min(16).max(256),
});

const approveSchema = z.object({
  pairingId: z.string().min(4).max(64),
  nonce: z.string().min(16).max(256),
  deviceName: z.string().min(1).max(80),
  manufacturer: z.string().min(1).max(60),
  model: z.string().min(1).max(80),
  androidVersion: z.string().min(1).max(40),
  accessibilityEnabled: z.boolean().default(false),
});

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function safeNonceEquals(expectedHashHex: string, rawNonce: string): boolean {
  const actualBuf = Buffer.from(sha256Hex(rawNonce), 'hex');
  const expectedBuf = Buffer.from(expectedHashHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function createPairingRouter(repo: TrinetraRepository) {
  const router = Router();
  const requireUser = createUserAuthMiddleware(repo);

  const deviceActionLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many pairing requests. Please wait a minute and try again.' },
  });

  // Web Dashboard creates a single-use, 2-minute expiring pairing request
  router.post('/create', requireUser, async (req, res) => {
    const pairingId = `pair_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    const nonce = crypto.randomBytes(32).toString('base64url');
    const expiresAtMs = Date.now() + 120 * 1000;
    const createdAt = new Date().toISOString();

    const record: PairingRequestRecord = {
      pairingId,
      ownerId: req.user!.uid,
      ownerEmail: req.user!.email,
      nonceHash: sha256Hex(nonce),
      status: 'pending',
      expiresAtMs,
      createdAt,
      approvedDeviceId: null,
    };

    await repo.createPairingRequest(record);

    const qrPayload = JSON.stringify({
      v: 1,
      app: 'TRINETRA',
      pairingId,
      nonce,
      expiresAt: expiresAtMs,
    });

    res.status(201).json({
      pairingId,
      expiresAt: expiresAtMs,
      qrPayload,
    });
  });

  // Web Dashboard polls pairing status
  router.get('/:pairingId/status', requireUser, async (req, res) => {
    const pairingId = String(req.params.pairingId);
    const record = await repo.getPairingRequest(pairingId);
    if (!record) {
      res.status(404).json({ error: 'Pairing request not found' });
      return;
    }
    if (record.ownerId !== req.user!.uid) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    let status = record.status;
    if (status === 'pending' && Date.now() > record.expiresAtMs) {
      status = 'expired';
      await repo.updatePairingRequest(pairingId, { status: 'expired' });
    }

    let approvedDeviceName: string | undefined;
    if (record.approvedDeviceId) {
      const device = await repo.getDevice(record.approvedDeviceId);
      approvedDeviceName = device?.name;
    }

    res.json({
      pairingId: record.pairingId,
      status,
      expiresAt: record.expiresAtMs,
      approvedDeviceId: record.approvedDeviceId,
      approvedDeviceName,
    });
  });

  // Android device inspects pairing details to display account email before user approval
  router.post('/inspect', deviceActionLimiter, async (req, res) => {
    const parsed = inspectSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid pairing payload' });
      return;
    }

    const record = await repo.getPairingRequest(parsed.data.pairingId);
    if (!record || !safeNonceEquals(record.nonceHash, parsed.data.nonce)) {
      res.status(404).json({ error: 'Pairing request not found or invalid token' });
      return;
    }

    if (record.status === 'pending' && Date.now() > record.expiresAtMs) {
      await repo.updatePairingRequest(record.pairingId, { status: 'expired' });
      res.status(410).json({ error: 'Pairing code expired' });
      return;
    }

    if (record.status !== 'pending') {
      res.status(409).json({ error: `Pairing request already ${record.status}` });
      return;
    }

    res.json({
      pairingId: record.pairingId,
      ownerEmail: record.ownerEmail,
      expiresAt: record.expiresAtMs,
      status: record.status,
    });
  });

  // Android user explicitly approves pairing -> single-use consumption + device token issuance
  router.post('/approve', deviceActionLimiter, async (req, res) => {
    const parsed = approveSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid pairing approval payload' });
      return;
    }

    const record = await repo.getPairingRequest(parsed.data.pairingId);
    if (!record || !safeNonceEquals(record.nonceHash, parsed.data.nonce)) {
      res.status(404).json({ error: 'Pairing request not found or invalid token' });
      return;
    }

    if (record.status === 'pending' && Date.now() > record.expiresAtMs) {
      await repo.updatePairingRequest(record.pairingId, { status: 'expired' });
      res.status(410).json({ error: 'Pairing code expired' });
      return;
    }

    if (record.status !== 'pending') {
      res.status(409).json({ error: `Pairing request already ${record.status}` });
      return;
    }

    const now = new Date().toISOString();
    const deviceId = `dev_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    const device: DeviceRecord = {
      id: deviceId,
      ownerId: record.ownerId,
      name: parsed.data.deviceName.trim(),
      manufacturer: parsed.data.manufacturer.trim(),
      model: parsed.data.model.trim(),
      androidVersion: parsed.data.androidVersion.trim(),
      status: 'online',
      batteryLevel: null,
      isCharging: false,
      networkType: 'Connected',
      quality: 'good',
      accessibilityEnabled: parsed.data.accessibilityEnabled,
      lastSeenAt: now,
      createdAt: now,
      revoked: false,
      tokenVersion: 1,
    };

    // Mark approved immediately so code cannot be reused
    await repo.updatePairingRequest(record.pairingId, {
      status: 'approved',
      approvedDeviceId: deviceId,
    });
    await repo.saveDevice(device);

    const deviceToken = signDeviceToken({
      deviceId,
      ownerId: record.ownerId,
      tokenVersion: device.tokenVersion,
    });

    res.status(201).json({
      ok: true,
      deviceId,
      deviceToken,
      ownerEmail: record.ownerEmail,
      deviceName: device.name,
    });
  });

  // Android user explicitly declines pairing -> invalidates request immediately
  router.post('/reject', deviceActionLimiter, async (req, res) => {
    const parsed = inspectSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid pairing payload' });
      return;
    }

    const record = await repo.getPairingRequest(parsed.data.pairingId);
    if (!record || !safeNonceEquals(record.nonceHash, parsed.data.nonce)) {
      res.status(404).json({ error: 'Pairing request not found' });
      return;
    }

    if (record.status === 'pending') {
      await repo.updatePairingRequest(record.pairingId, { status: 'rejected' });
    }

    res.json({ ok: true, status: 'rejected' });
  });

  return router;
}
