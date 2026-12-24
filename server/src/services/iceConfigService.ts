import crypto from 'node:crypto';
import { env } from '../config/env.js';

export interface IceServerEntry {
  urls: string | string[];
  username?: string;
  credential?: string;
}

/**
 * Generates time-limited coturn TURN REST credentials (RFC-compatible HMAC-SHA1)
 * so the shared TURN secret never leaves the backend server.
 */
export function generateEphemeralIceServers(subjectId: string, ttlSeconds = 3600): IceServerEntry[] {
  const servers: IceServerEntry[] = [
    {
      urls: [
        env.STUN_URL,
        'stun:stun1.l.google.com:19302',
        'stun:stun.cloudflare.com:3478',
      ].filter((u, idx, arr) => Boolean(u) && arr.indexOf(u) === idx),
    },
  ];

  if (env.TURN_URL && env.TURN_SHARED_SECRET) {
    const expiryUnix = Math.floor(Date.now() / 1000) + ttlSeconds;
    const username = `${expiryUnix}:${subjectId}`;
    const credential = crypto
      .createHmac('sha1', env.TURN_SHARED_SECRET)
      .update(username)
      .digest('base64');

    servers.push({
      urls: env.TURN_URL.split(',').map((u) => u.trim()),
      username,
      credential,
    });
  }

  return servers;
}
