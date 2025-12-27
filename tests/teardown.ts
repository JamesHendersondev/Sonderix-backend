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

  console.log(
    '\x1b[1;32m' + '='.repeat(process.stdout.columns || 80) + '\x1b[0m'
  );
  console.log('GIT CI DEBUGGING');
  console.log(env.PORT);
  console.log(env.ADMIN_PASSWORD);
  console.log(env.SMTP_PASS);
  console.log(
    '\x1b[1;31m' + '-'.repeat(process.stdout.columns || 80) + '\x1b[0m'
  );

  if (redis.status === 'ready') {
    await withTimeout(redis.flushall(), 'redis flush');
  }
});
