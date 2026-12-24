import { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { hasFirebaseConfig, revokeFirebaseUserTokens } from '../../config/firebase.js';
import { createUserAuthMiddleware } from '../../middleware/auth.js';
import { signDevUserToken } from '../../services/tokenService.js';
import type { TrinetraRepository } from '../../store/repository.js';
import type { SignalingControlBus } from '../signaling/controlBus.js';

const devTokenSchema = z.object({
  uid: z.string().min(2).max(128).optional(),
  email: z.string().email(),
  displayName: z.string().min(1).max(80).optional(),
});

export function createAuthRouter(repo: TrinetraRepository, controlBus?: SignalingControlBus) {
  const router = Router();
  const requireUser = createUserAuthMiddleware(repo);

  if (env.NODE_ENV !== 'production' && !hasFirebaseConfig()) {
    router.post('/dev-token', async (req, res) => {
      const parsed = devTokenSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid payload', details: parsed.error.flatten() });
        return;
      }

      const uid =
        parsed.data.uid ??
        `dev_${Buffer.from(parsed.data.email.toLowerCase()).toString('hex').slice(0, 16)}`;
      const now = new Date().toISOString();
      const existing = await repo.getUser(uid);
      if (!existing) {
        await repo.upsertUser({
          uid,
          email: parsed.data.email.toLowerCase(),
          displayName: parsed.data.displayName ?? parsed.data.email.split('@')[0] ?? 'Operator',
          createdAt: now,
          updatedAt: now,
          tokensRevokedAtMs: 0,
        });
      }

      const token = signDevUserToken({
        uid,
        email: parsed.data.email.toLowerCase(),
        displayName: parsed.data.displayName,
      });
      res.json({ token, uid });
    });
  }

  router.get('/me', requireUser, async (req, res) => {
    const { uid, email, displayName } = req.user!;
    const now = new Date().toISOString();
    let user = await repo.getUser(uid);
    if (!user) {
      user = {
        uid,
        email,
        displayName: displayName ?? (email.split('@')[0] || 'Operator'),
        createdAt: now,
        updatedAt: now,
        tokensRevokedAtMs: 0,
      };
      await repo.upsertUser(user);
    }
    res.json({ user });
  });

  router.post('/logout-all', requireUser, async (req, res) => {
    const { uid } = req.user!;
    const nowMs = Date.now() + 1000;
    await repo.setTokensRevokedAt(uid, nowMs);

    if (hasFirebaseConfig()) {
      await revokeFirebaseUserTokens(uid);
    }

    // Revoke all device tokens & terminate active sessions for this user
    const devices = await repo.listDevicesByOwner(uid);
    await Promise.all(
      devices.map((d) =>
        repo.updateDevice(d.id, {
          tokenVersion: d.tokenVersion + 1,
          status: 'offline',
        })
      )
    );

    const active = await repo.listActiveSessionsByOwner(uid);
    const endedAt = new Date().toISOString();
    await Promise.all(
      active.map(async (session) => {
        await repo.deleteActiveSession(session.sessionId);
        await repo.addSessionHistory({
          sessionId: session.sessionId,
          ownerId: uid,
          deviceId: session.deviceId,
          deviceName: session.deviceName,
          startedAt: session.startedAt,
          endedAt,
          durationSeconds: Math.max(
            0,
            Math.round((Date.parse(endedAt) - Date.parse(session.startedAt)) / 1000)
          ),
          endReason: 'Logout from all devices',
        });
      })
    );

    controlBus?.notifyUserLogoutAll(uid);
    res.json({ ok: true, revokedAtMs: nowMs });
  });

  return router;
}
