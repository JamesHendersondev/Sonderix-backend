import 'reflect-metadata';

import { afterEach } from 'vitest';

import { env } from '@/config/env';
import prisma from '@/lib/prisma';
import redis from '@/lib/redis';

const tables = [
  '"VerificationToken"',
  '"Session"',
  '"Authenticator"',
  '"Subscription"',
  '"User"',
];

const CLEANUP_TIMEOUT_MS = 7_500;

console.log(
  '\x1b[1;32m' + '='.repeat(process.stdout.columns || 80) + '\x1b[0m'
);
console.log('GIT CI DEBUGGING');
console.log('Environment', env.NODE_ENV ?? null);
console.log('PORT', env.PORT ?? null);
console.log('ADMIN_PASSWORD', env.ADMIN_PASSWORD ?? null);
console.log('SMTP_PASS', env.SMTP_PASS ?? null);
console.log(
  '\x1b[1;31m' + '-'.repeat(process.stdout.columns || 80) + '\x1b[0m'
);

const withTimeout = async <T>(
  promise: Promise<T>,
  task: string
): Promise<T | undefined> => {
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) =>
        setTimeout(
          () => reject(new Error(`${task} timed out`)),
          CLEANUP_TIMEOUT_MS
        )
      ),
    ]);
  } catch (error) {
    console.warn(
      `[vitest teardown] ${task} failed: ${(error as Error).message}`
    );
    return undefined;
  }
};

afterEach(async () => {
  if (process.env.SKIP_DB_CLEANUP === 'true') {
    return;
  }

  await withTimeout(
    prisma.$executeRawUnsafe(
      `TRUNCATE TABLE ${tables.join(', ')} RESTART IDENTITY CASCADE`
    ),
    'database cleanup'
  );
  if (redis.status === 'ready') {
    await withTimeout(redis.flushall(), 'redis flush');
  }
});
