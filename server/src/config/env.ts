import crypto from 'node:crypto';
import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().optional(),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  JWT_SECRET: z.string().optional(),
  FIREBASE_PROJECT_ID: z.string().optional(),
  FIREBASE_CLIENT_EMAIL: z.string().optional(),
  FIREBASE_PRIVATE_KEY: z.string().optional(),
  STUN_URL: z.string().default('stun:stun.l.google.com:19302'),
  TURN_URL: z.string().optional(),
  TURN_SHARED_SECRET: z.string().optional(),
});

const parsed = envSchema.parse(process.env);
const isCloudRun = Boolean(process.env.K_SERVICE);

export const env = {
  ...parsed,
  PORT: parsed.PORT ?? (isCloudRun ? 8080 : 4000),
  IS_CLOUD_RUN: isCloudRun,
  JWT_SECRET:
    parsed.JWT_SECRET && parsed.JWT_SECRET.length >= 16
      ? parsed.JWT_SECRET
      : crypto.randomBytes(32).toString('hex'),
  FIREBASE_PRIVATE_KEY: parsed.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
};

export function hasServiceAccountConfig(): boolean {
  return Boolean(
    env.FIREBASE_PROJECT_ID && env.FIREBASE_CLIENT_EMAIL && env.FIREBASE_PRIVATE_KEY
  );
}
