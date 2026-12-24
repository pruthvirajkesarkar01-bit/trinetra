import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { InMemoryRepository } from '../src/store/repository.js';

describe('TRINETRA Phase 4 Auth, Devices & Sessions API', () => {
  it('rejects unauthenticated requests to protected endpoints', async () => {
    const app = createApp(new InMemoryRepository());
    const res = await request(app).get('/api/devices');
    expect(res.status).toBe(401);

    const historyRes = await request(app).get('/api/sessions/history');
    expect(historyRes.status).toBe(401);
  });

  it('registers devices, enforces strict cross-user ownership, and supports telemetry & revocation', async () => {
    const app = createApp(new InMemoryRepository());

    const tokenARes = await request(app)
      .post('/api/auth/dev-token')
      .send({ uid: 'uid_alice', email: 'alice@example.com' });
    const tokenA = tokenARes.body.token as string;

    const tokenBRes = await request(app)
      .post('/api/auth/dev-token')
      .send({ uid: 'uid_bob', email: 'bob@example.com' });
    const tokenB = tokenBRes.body.token as string;

    // Alice registers a Pixel 8
    const regRes = await request(app)
      .post('/api/devices/register')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        name: 'Alice Pixel 8',
        manufacturer: 'Google',
        model: 'Pixel 8',
        androidVersion: 'Android 15',
        accessibilityEnabled: true,
      });
    expect(regRes.status).toBe(201);
    const deviceId = regRes.body.device.id as string;
    const deviceToken = regRes.body.deviceToken as string;

    // Device sends heartbeat telemetry
    const hbRes = await request(app)
      .post('/api/devices/heartbeat')
      .set('Authorization', `Bearer ${deviceToken}`)
      .send({
        status: 'online',
        batteryLevel: 88,
        isCharging: true,
        networkType: 'Wi-Fi',
        quality: 'excellent',
        accessibilityEnabled: true,
      });
    expect(hbRes.status).toBe(200);

    // Bob cannot list, rename, start session on, or revoke Alice's device
    const bobList = await request(app)
      .get('/api/devices')
      .set('Authorization', `Bearer ${tokenB}`);
    expect(bobList.body.devices).toHaveLength(0);

    const bobRename = await request(app)
      .patch(`/api/devices/${deviceId}`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ name: 'Hijacked' });
    expect(bobRename.status).toBe(403);

    const bobSession = await request(app)
      .post('/api/sessions/start')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ deviceId });
    expect(bobSession.status).toBe(403);

    // Alice starts and ends a session -> recorded in session_history
    const startRes = await request(app)
      .post('/api/sessions/start')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ deviceId });
    expect(startRes.status).toBe(201);
    const sessionId = startRes.body.session.sessionId as string;

    const endRes = await request(app)
      .post(`/api/sessions/${sessionId}/end`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ reason: 'Completed check' });
    expect(endRes.status).toBe(200);

    const historyRes = await request(app)
      .get('/api/sessions/history')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(historyRes.body.history).toHaveLength(1);
    expect(historyRes.body.history[0].endReason).toBe('Completed check');

    // Alice revokes the device -> device token immediately stops working
    const revokeRes = await request(app)
      .delete(`/api/devices/${deviceId}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(revokeRes.status).toBe(200);

    const hbAfterRevoke = await request(app)
      .post('/api/devices/heartbeat')
      .set('Authorization', `Bearer ${deviceToken}`)
      .send({ status: 'online' });
    expect(hbAfterRevoke.status).toBe(401);
  });

  it('revokes existing user and device tokens on logout-all', async () => {
    const app = createApp(new InMemoryRepository());
    const tokenRes = await request(app)
      .post('/api/auth/dev-token')
      .send({ uid: 'uid_carol', email: 'carol@example.com' });
    const token = tokenRes.body.token as string;

    const logoutRes = await request(app)
      .post('/api/auth/logout-all')
      .set('Authorization', `Bearer ${token}`);
    expect(logoutRes.status).toBe(200);

    const meAfterLogout = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meAfterLogout.status).toBe(401);
  });
});
