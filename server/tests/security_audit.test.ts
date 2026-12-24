import http from 'node:http';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { createApp } from '../src/app.js';
import { SignalingControlBus } from '../src/modules/signaling/controlBus.js';
import { attachSignalingServer } from '../src/modules/signaling/signalingServer.js';
import { signDeviceToken, signSessionToken } from '../src/services/tokenService.js';
import { InMemoryRepository } from '../src/store/repository.js';

describe('TRINETRA Phase 9 Security Audit Suite', () => {
  const servers: http.Server[] = [];

  afterEach(async () => {
    await Promise.all(servers.map((s) => new Promise<void>((resolve) => s.close(() => resolve()))));
    servers.length = 0;
  });

  it('sets Helmet security headers and rejects oversized payloads', async () => {
    const app = createApp(new InMemoryRepository());
    const health = await request(app).get('/health');
    expect(health.headers['x-content-type-options']).toBe('nosniff');
    expect(health.headers['x-powered-by']).toBeUndefined();

    const oversized = 'x'.repeat(300 * 1024);
    const res = await request(app)
      .post('/api/auth/dev-token')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ email: 'a@b.com', padding: oversized }));
    expect(res.status).toBe(413);
  });

  it('blocks cross-type token confusion and forged signatures', async () => {
    const repo = new InMemoryRepository();
    const app = createApp(repo);

    const tokenRes = await request(app)
      .post('/api/auth/dev-token')
      .send({ uid: 'uid_sec1', email: 'sec1@trinetra.io' });
    const userToken = tokenRes.body.token as string;

    const regRes = await request(app)
      .post('/api/devices/register')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        name: 'Sec Phone',
        manufacturer: 'Google',
        model: 'Pixel 8',
        androidVersion: 'Android 15',
      });
    const deviceId = regRes.body.device.id as string;
    const deviceToken = regRes.body.deviceToken as string;

    // Tampered user token rejected
    const tampered = `${userToken.slice(0, -4)}zzzz`;
    const tamperedRes = await request(app)
      .get('/api/devices')
      .set('Authorization', `Bearer ${tampered}`);
    expect(tamperedRes.status).toBe(401);

    // Device token cannot call user endpoints
    const deviceOnUser = await request(app)
      .get('/api/devices')
      .set('Authorization', `Bearer ${deviceToken}`);
    expect(deviceOnUser.status).toBe(401);

    // User token cannot call device heartbeat endpoint
    const userOnDevice = await request(app)
      .post('/api/devices/heartbeat')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ status: 'online' });
    expect(userOnDevice.status).toBe(401);

    // Session token cannot act as device token or user token
    const sessToken = signSessionToken({
      sessionId: 'sess_fake',
      deviceId,
      ownerId: 'uid_sec1',
      role: 'web',
    });
    const sessOnUser = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${sessToken}`);
    expect(sessOnUser.status).toBe(401);
  });

  it('prevents cross-tenant access to pairing status, ICE servers, and session termination', async () => {
    const repo = new InMemoryRepository();
    const app = createApp(repo);

    const aliceToken = (
      await request(app).post('/api/auth/dev-token').send({ uid: 'alice', email: 'alice@t.io' })
    ).body.token as string;
    const bobToken = (
      await request(app).post('/api/auth/dev-token').send({ uid: 'bob', email: 'bob@t.io' })
    ).body.token as string;

    const pairRes = await request(app)
      .post('/api/pairing/create')
      .set('Authorization', `Bearer ${aliceToken}`);
    const pairingId = pairRes.body.pairingId as string;

    // Bob cannot inspect Alice's pairing status
    const bobPairStatus = await request(app)
      .get(`/api/pairing/${pairingId}/status`)
      .set('Authorization', `Bearer ${bobToken}`);
    expect(bobPairStatus.status).toBe(403);

    const regRes = await request(app)
      .post('/api/devices/register')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        name: 'Alice Phone',
        manufacturer: 'Google',
        model: 'Pixel',
        androidVersion: 'Android 15',
      });
    const deviceId = regRes.body.device.id as string;

    const sessRes = await request(app)
      .post('/api/sessions/start')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ deviceId });
    const sessionId = sessRes.body.session.sessionId as string;

    // Bob cannot fetch Alice's ICE/TURN servers or terminate Alice's session
    const bobIce = await request(app)
      .get(`/api/sessions/${sessionId}/ice-servers`)
      .set('Authorization', `Bearer ${bobToken}`);
    expect(bobIce.status).toBe(403);

    const bobEnd = await request(app)
      .post(`/api/sessions/${sessionId}/end`)
      .set('Authorization', `Bearer ${bobToken}`);
    expect(bobEnd.status).toBe(403);
  });

  it('force-closes live Android and Web WebSockets immediately upon device revocation', async () => {
    const repo = new InMemoryRepository();
    const controlBus = new SignalingControlBus();
    const app = createApp(repo, controlBus);
    const server = http.createServer(app);
    attachSignalingServer(server, repo, controlBus);
    servers.push(server);

    await new Promise<void>((resolve) => server.listen(0, resolve));
    const port = (server.address() as { port: number }).port;

    const userToken = (
      await request(app).post('/api/auth/dev-token').send({ uid: 'uid_live', email: 'live@t.io' })
    ).body.token as string;

    const regRes = await request(app)
      .post('/api/devices/register')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        name: 'Live Revoke Phone',
        manufacturer: 'Google',
        model: 'Pixel 9',
        androidVersion: 'Android 15',
      });
    const deviceId = regRes.body.device.id as string;
    const deviceToken = regRes.body.deviceToken as string;

    const sessRes = await request(app)
      .post('/api/sessions/start')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ deviceId });
    const sessionToken = sessRes.body.sessionToken as string;

    const androidWs = new WebSocket(
      `ws://127.0.0.1:${port}/ws?role=android&token=${encodeURIComponent(deviceToken)}`
    );
    const webWs = new WebSocket(
      `ws://127.0.0.1:${port}/ws?role=web&token=${encodeURIComponent(sessionToken)}`
    );

    await Promise.all([
      new Promise<void>((r) => androidWs.once('message', () => r())),
      new Promise<void>((r) => webWs.once('message', () => r())),
    ]);

    const androidClosed = new Promise<number>((r) => androidWs.once('close', (code) => r(code)));
    const webClosed = new Promise<number>((r) => webWs.once('close', (code) => r(code)));

    const revokeRes = await request(app)
      .delete(`/api/devices/${deviceId}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(revokeRes.status).toBe(200);

    expect(await androidClosed).toBe(4003);
    expect(await webClosed).toBe(4003);

    // Forged device token with stale version cannot reconnect
    const staleToken = signDeviceToken({ deviceId, ownerId: 'uid_live', tokenVersion: 1 });
    const retryWs = new WebSocket(
      `ws://127.0.0.1:${port}/ws?role=android&token=${encodeURIComponent(staleToken)}`
    );
    const retryCode = await new Promise<number>((r) => retryWs.once('close', (code) => r(code)));
    expect(retryCode).toBe(4001);
  });

  it('enforces pairing inspect rate limiting (429)', async () => {
    const app = createApp(new InMemoryRepository());
    let sawRateLimit = false;
    for (let i = 0; i < 35; i += 1) {
      const res = await request(app)
        .post('/api/pairing/inspect')
        .send({ pairingId: 'pair_missing', nonce: '1234567890abcdef1234567890abcdef' });
      if (res.status === 429) {
        sawRateLimit = true;
        break;
      }
    }
    expect(sawRateLimit).toBe(true);
  });
});
