import { execSync } from 'node:child_process';
import { resolve } from 'node:path';
import { config } from 'dotenv';

export default async function setup(): Promise<() => Promise<void>> {
  config({ path: resolve(__dirname, '../.env.test'), override: true });
  process.env.NODE_ENV = 'test';

  try {
    execSync('npx prisma migrate deploy', {
      stdio: 'inherit',
      env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL },
    });
  } catch {
    execSync('npx prisma db push --force-reset', {
      stdio: 'inherit',
      env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL },
    });
  }

  const [
    { default: prisma },
    { default: emailQueue },
    { default: redis },
    { default: app },
  ] = await Promise.all([
    import('../src/lib/prisma'),
    import('../src/lib/queue'),
    import('../src/lib/redis'),
    import('../src/app'),
  ]);

  Reflect.set(globalThis, 'app', app);

  return async () => {
    await emailQueue.close();
    if (!['end', 'close'].includes(redis.status)) await redis.quit();
    await prisma.$disconnect();
  };
}
