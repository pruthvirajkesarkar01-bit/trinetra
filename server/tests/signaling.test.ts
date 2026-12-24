import http from 'node:http';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { createApp } from '../src/app.js';
import { attachSignalingServer } from '../src/modules/signaling/signalingServer.js';
import { generateEphemeralIceServers } from '../src/services/iceConfigService.js';
import { InMemoryRepository } from '../src/store/repository.js';

function nextJsonMessage(ws: WebSocket): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('WS message timeout')), 4000);
    ws.once('message', (data) => {
      clearTimeout(timer);
      resolve(JSON.parse(data.toString()) as Record<string, unknown>);
    });
  });
}

describe('TRINETRA Phase 7 WebSocket Signaling & ICE', () => {
  const serversToClose: http.Server[] = [];

  afterEach(async () => {
    await Promise.all(
      serversToClose.map(
        (srv) => new Promise<void>((resolve) => srv.close(() => resolve()))
      )
    );
    serversToClose.length = 0;
  });

  it('generates STUN ICE entries', () => {
    const servers = generateEphemeralIceServers('usr_1:sess_1');
    expect(servers.length).toBeGreaterThanOrEqual(1);
    expect(String(servers[0].urls)).toContain('stun:');
  });

  it('rejects unauthenticated signaling connections and relays authorized SDP/ICE/emergency stop', async () => {
    const repo = new InMemoryRepository();
    const app = createApp(repo);
    const server = http.createServer(app);
    attachSignalingServer(server, repo);
    serversToClose.push(server);

    await new Promise<void>((resolve) => server.listen(0, resolve));
    const port = (server.address() as { port: number }).port;

    // 1. Unauthenticated WS must close with 4001
    const unauthWs = new WebSocket(`ws://127.0.0.1:${port}/ws?role=web&token=invalid`);
    const closeCode = await new Promise<number>((resolve) => {
      unauthWs.once('close', (code) => resolve(code));
    });
    expect(closeCode).toBe(4001);

    // 2. Register user & device, start session
    const tokenRes = await request(app)
      .post('/api/auth/dev-token')
      .send({ uid: 'uid_rtc', email: 'rtc@trinetra.io' });
    const userToken = tokenRes.body.token as string;

    const regRes = await request(app)
      .post('/api/devices/register')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        name: 'Stream Phone',
        manufacturer: 'Google',
        model: 'Pixel 8',
        androidVersion: 'Android 15',
      });
    const deviceId = regRes.body.device.id as string;
    const deviceToken = regRes.body.deviceToken as string;

    const sessionRes = await request(app)
      .post('/api/sessions/start')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ deviceId });
    expect(sessionRes.status).toBe(201);
    const sessionId = sessionRes.body.session.sessionId as string;
    const sessionToken = sessionRes.body.sessionToken as string;

    // 3. Connect Android and Web sockets
    const androidWs = new WebSocket(
      `ws://127.0.0.1:${port}/ws?role=android&token=${encodeURIComponent(deviceToken)}`
    );
    const androidHello = await nextJsonMessage(androidWs);
    expect(androidHello.type).toBe('connected');

    const webWs = new WebSocket(
      `ws://127.0.0.1:${port}/ws?role=web&token=${encodeURIComponent(sessionToken)}`
    );
    const webHello = await nextJsonMessage(webWs);
    expect(webHello.type).toBe('connected');
    expect(webHello.deviceOnline).toBe(true);

    // 4. Web sends session_request -> Android receives it
    const androidReqPromise = nextJsonMessage(androidWs);
    webWs.send(JSON.stringify({ type: 'session_request', sessionId }));
    const androidReq = await androidReqPromise;
    expect(androidReq.type).toBe('session_request');
    expect(androidReq.sessionId).toBe(sessionId);

    // 5. Android grants consent & relays SDP answer after Web offer
    const webConsentPromise = nextJsonMessage(webWs);
    androidWs.send(JSON.stringify({ type: 'consent_granted', sessionId, width: 720, height: 1280 }));
    const webConsent = await webConsentPromise;
    expect(webConsent.type).toBe('consent_granted');

    const androidOfferPromise = nextJsonMessage(androidWs);
    webWs.send(JSON.stringify({ type: 'sdp_offer', sessionId, sdp: 'v=0\r\nm=video...' }));
    const androidOffer = await androidOfferPromise;
    expect(androidOffer.type).toBe('sdp_offer');

    // 6. Emergency stop ends session & records history
    const webStopPromise = nextJsonMessage(webWs);
    androidWs.send(JSON.stringify({ type: 'emergency_stop', sessionId }));
    const webStop = await webStopPromise;
    expect(webStop.type).toBe('emergency_stop');

    const historyRes = await request(app)
      .get('/api/sessions/history')
      .set('Authorization', `Bearer ${userToken}`);
    expect(historyRes.body.history).toHaveLength(1);
    expect(historyRes.body.history[0].endReason).toBe('Emergency stop triggered');

    androidWs.close();
    webWs.close();
  });
});
