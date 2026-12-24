# WebRTC & STUN/TURN Configuration

TRINETRA uses DTLS-SRTP encrypted WebRTC with STUN for direct NAT traversal and TURN relay for symmetric NATs or mobile carrier CGNAT.

## 1. Ephemeral TURN Credential Architecture
- The shared `TURN_SHARED_SECRET` lives **only** on `server/` (`server/.env`) and on the `coturn` host (`infra/coturn/turnserver.conf`).
- When a session starts (`POST /api/sessions/start` or `GET /api/sessions/:sessionId/ice-servers`), `iceConfigService.ts` generates time-limited HMAC-SHA1 credentials (`ttl = 3600s`) scoped to the session.

## 2. Running Coturn
1. Copy `infra/coturn/turnserver.conf.example` to `/etc/turnserver.conf`.
2. Set `static-auth-secret` to match `TURN_SHARED_SECRET` in `server/.env`.
3. Open firewall ports:
   - `3478/udp` and `3478/tcp` (STUN/TURN)
   - `5349/tcp` (TURNS over TLS, recommended for restrictive corporate Wi-Fi)
   - `49152-65535/udp` (TURN media relay ports)
4. Configure `server/.env`:
   ```env
   STUN_URL=stun:stun.l.google.com:19302
   TURN_URL=turn:turn.yourdomain.com:3478,turns:turn.yourdomain.com:5349?transport=tcp
   TURN_SHARED_SECRET=your-matching-secret
   ```

## 3. Adaptive Bitrate Profiles
- `auto`: up to 2.8 Mbps, 30 fps
- `1080p`: up to 4.2 Mbps, 30 fps
- `720p`: up to 2.2 Mbps, 30 fps
- `480p`: up to 950 kbps, 24 fps
