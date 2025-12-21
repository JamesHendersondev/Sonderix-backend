import 'reflect-metadata';

import { execSync } from 'node:child_process';

const setup = async (): Promise<() => Promise<void>> => {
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
    import('@/lib/prisma'),
    import('@/lib/queue'),
    import('@/lib/redis'),
    import('@/app'),
  ]);

  Reflect.set(globalThis, 'app', app);

  return async () => {
    await emailQueue.close();
    if (!['end', 'close'].includes(redis.status)) await redis.quit();
    await prisma.$disconnect();
  };
};
export default setup;
