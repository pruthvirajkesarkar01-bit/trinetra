import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { InMemoryRepository } from '../src/store/repository.js';

describe('TRINETRA Phase 5 QR Pairing API', () => {
  it('completes single-use QR pairing, rejects reuse, and authenticates the paired device', async () => {
    const repo = new InMemoryRepository();
    const app = createApp(repo);

    const tokenRes = await request(app)
      .post('/api/auth/dev-token')
      .send({ uid: 'uid_pair_owner', email: 'owner@trinetra.io' });
    const userToken = tokenRes.body.token as string;

    const createRes = await request(app)
      .post('/api/pairing/create')
      .set('Authorization', `Bearer ${userToken}`);
    expect(createRes.status).toBe(201);

    const parsedQr = JSON.parse(createRes.body.qrPayload as string) as {
      pairingId: string;
      nonce: string;
    };

    // Wrong nonce must fail
    const badInspect = await request(app)
      .post('/api/pairing/inspect')
      .send({ pairingId: parsedQr.pairingId, nonce: 'wrong-nonce-value-123456' });
    expect(badInspect.status).toBe(404);

    // Valid inspect reveals ownerEmail for Android user consent
    const inspectRes = await request(app)
      .post('/api/pairing/inspect')
      .send({ pairingId: parsedQr.pairingId, nonce: parsedQr.nonce });
    expect(inspectRes.status).toBe(200);
    expect(inspectRes.body.ownerEmail).toBe('owner@trinetra.io');

    // Android approves pairing
    const approveRes = await request(app)
      .post('/api/pairing/approve')
      .send({
        pairingId: parsedQr.pairingId,
        nonce: parsedQr.nonce,
        deviceName: 'Pixel 9 Pro',
        manufacturer: 'Google',
        model: 'Pixel 9 Pro',
        androidVersion: 'Android 15',
        accessibilityEnabled: true,
      });
    expect(approveRes.status).toBe(201);
    const deviceToken = approveRes.body.deviceToken as string;

    // Reusing the same QR code must be rejected with 409
    const reuseRes = await request(app)
      .post('/api/pairing/approve')
      .send({
        pairingId: parsedQr.pairingId,
        nonce: parsedQr.nonce,
        deviceName: 'Rogue Phone',
        manufacturer: 'Unknown',
        model: 'Evil',
        androidVersion: 'Android 15',
      });
    expect(reuseRes.status).toBe(409);

    // Web polling sees approved status + device in owner's device list
    const statusRes = await request(app)
      .get(`/api/pairing/${parsedQr.pairingId}/status`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.status).toBe('approved');
    expect(statusRes.body.approvedDeviceName).toBe('Pixel 9 Pro');

    const devicesRes = await request(app)
      .get('/api/devices')
      .set('Authorization', `Bearer ${userToken}`);
    expect(devicesRes.body.devices).toHaveLength(1);
    expect(devicesRes.body.devices[0].name).toBe('Pixel 9 Pro');

    // Newly issued deviceToken works for heartbeat
    const hbRes = await request(app)
      .post('/api/devices/heartbeat')
      .set('Authorization', `Bearer ${deviceToken}`)
      .send({ status: 'online', batteryLevel: 95, networkType: 'Wi-Fi' });
    expect(hbRes.status).toBe(200);
  });

  it('rejects expired pairing requests and invalidated rejected requests', async () => {
    const repo = new InMemoryRepository();
    const app = createApp(repo);

    const tokenRes = await request(app)
      .post('/api/auth/dev-token')
      .send({ uid: 'uid_pair_2', email: 'two@trinetra.io' });
    const userToken = tokenRes.body.token as string;

    const createRes = await request(app)
      .post('/api/pairing/create')
      .set('Authorization', `Bearer ${userToken}`);
    const parsedQr = JSON.parse(createRes.body.qrPayload as string) as {
      pairingId: string;
      nonce: string;
    };

    // User rejects on Android -> cannot later approve
    const rejectRes = await request(app)
      .post('/api/pairing/reject')
      .send({ pairingId: parsedQr.pairingId, nonce: parsedQr.nonce });
    expect(rejectRes.status).toBe(200);

    const approveRejected = await request(app)
      .post('/api/pairing/approve')
      .send({
        pairingId: parsedQr.pairingId,
        nonce: parsedQr.nonce,
        deviceName: 'Pixel',
        manufacturer: 'Google',
        model: 'Pixel',
        androidVersion: 'Android 14',
      });
    expect(approveRejected.status).toBe(409);

    // Expired request returns 410
    const createRes2 = await request(app)
      .post('/api/pairing/create')
      .set('Authorization', `Bearer ${userToken}`);
    const parsedQr2 = JSON.parse(createRes2.body.qrPayload as string) as {
      pairingId: string;
      nonce: string;
    };
    await repo.updatePairingRequest(parsedQr2.pairingId, { expiresAtMs: Date.now() - 1000 });

    const expiredApprove = await request(app)
      .post('/api/pairing/approve')
      .send({
        pairingId: parsedQr2.pairingId,
        nonce: parsedQr2.nonce,
        deviceName: 'Pixel',
        manufacturer: 'Google',
        model: 'Pixel',
        androidVersion: 'Android 14',
      });
    expect(expiredApprove.status).toBe(410);
  });
});
