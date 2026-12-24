import http from 'node:http';
import { createApp, createDefaultRepository } from './app.js';
import { env } from './config/env.js';
import { getFirestoreDb } from './config/firebase.js';
import { SignalingControlBus } from './modules/signaling/controlBus.js';
import { attachSignalingServer } from './modules/signaling/signalingServer.js';
import { initializeSigningSecret } from './services/tokenService.js';

async function main() {
  const db = getFirestoreDb();
  await initializeSigningSecret(db);

  const repository = createDefaultRepository();
  const controlBus = new SignalingControlBus();
  const app = createApp(repository, controlBus);
  const server = http.createServer(app);

  const wss = attachSignalingServer(server, repository, controlBus);
  const host = env.IS_CLOUD_RUN ? '0.0.0.0' : '127.0.0.1';

  server.listen(env.PORT, host, () => {
    console.log(`TRINETRA backend and signaling server listening on http://${host}:${env.PORT}`);
  });

  function shutdown(signal: string) {
    console.log(`Received ${signal}, shutting down TRINETRA backend gracefully...`);
    wss.clients.forEach((client) => client.close(1001, 'Server shutting down'));
    wss.close(() => {
      server.close(() => {
        process.exit(0);
      });
    });
    setTimeout(() => process.exit(1), 5000).unref();
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => {
  console.error('Failed to start TRINETRA server:', err);
  process.exit(1);
});
