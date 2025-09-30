import { execSync } from 'node:child_process';
import { resolve } from 'node:path';
import { config } from 'dotenv';
import prisma from '../src/lib/prisma';
import emailQueue from '../src/lib/queue';
import redis from '../src/lib/redis';
import { env } from '../src/config/env';

export default async function setup(): Promise<() => Promise<void>> {
  const envPath = resolve(__dirname, '../.env.test');
  config({ path: envPath, override: true });

  process.env.NODE_ENV = 'test';

  console.log('');
  console.log('');
  console.log('');

  console.log('process.env Try');
  console.log('');

  console.log('NODE_ENV', process.env.NODE_ENV);
  console.log('DATABASE_URL', process.env.DATABASE_URL);
  console.log('REDIS_URL', process.env.REDIS_URL);
  console.log('SMTP_HOST', process.env.SMTP_HOST);
  console.log('SMTP_PORT', process.env.SMTP_PORT);
  console.log('SMTP_USER', process.env.SMTP_USER);
  console.log('SMTP_PASS', process.env.SMTP_PASS);
  console.log('SMTP_FROM', process.env.SMTP_FROM);

  console.log('');
  console.log('Env Config Try');
  console.log('');

  console.log('NODE_ENV', env.NODE_ENV);
  console.log('DATABASE_URL', env.DATABASE_URL);
  console.log('REDIS_URL', env.REDIS_URL);
  console.log('SMTP_HOST', env.SMTP_HOST);
  console.log('SMTP_PORT', env.SMTP_PORT);
  console.log('SMTP_USER', env.SMTP_USER);
  console.log('SMTP_PASS', env.SMTP_PASS);
  console.log('SMTP_FROM', env.SMTP_FROM);
  console.log('');
  console.log('');
  console.log('');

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
