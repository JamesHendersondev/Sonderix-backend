import { execSync } from 'node:child_process';
import { resolve } from 'node:path';
import { config } from 'dotenv';
import prisma from '../src/lib/prisma';
import emailQueue from '../src/lib/queue';
import redis from '../src/lib/redis';

export default async function setup(): Promise<() => Promise<void>> {
  const envPath = resolve(__dirname, '../.env.test');
  config({ path: envPath, override: false });

  process.env.NODE_ENV = 'test';

  execSync('npx prisma migrate deploy', {
    stdio: 'inherit',
    env: {
      ...process.env,
      DATABASE_URL: process.env.DATABASE_URL,
    },
  });

  const { default: app } = await import('../src/app');
  Reflect.set(globalThis, 'app', app);

  return async () => {
    await emailQueue.close();
    if (!['end', 'close'].includes(redis.status)) {
      await redis.quit();
    }
    await prisma.$disconnect();
  };
}
