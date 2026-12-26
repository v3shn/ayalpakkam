import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const rootDir = join(here, '..', '..');

const envFile = join(rootDir, '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

const number = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const production = process.env.NODE_ENV === 'production';

export const config = {
  production,
  port: number(process.env.PORT, 4000),
  databaseUrl: process.env.DATABASE_URL || '',
  dataDir: join(here, '..', '.data'),
  // Sample data is on by default while developing and off by default in production.
  demo: process.env.DEMO_MODE ? process.env.DEMO_MODE === 'true' : !production,
  stepMinutes: number(process.env.ESCALATION_STEP_MINUTES, 15),
  offerTimeoutMinutes: number(process.env.OFFER_TIMEOUT_MINUTES, 10),
  // How many proxies sit in front of the app. Most hosting services have 1.
  trustProxy: number(process.env.TRUST_PROXY, 0),
  timeZone: 'Asia/Kolkata',
};
