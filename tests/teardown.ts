import { afterEach, describe } from 'vitest';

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

describe('teardown hooks', () => {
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
});
