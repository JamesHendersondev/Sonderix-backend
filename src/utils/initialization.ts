import '@/config/env';

import { logger } from '@/lib/logger';
import prisma from '@/lib/prisma';
import redis from '@/lib/redis';

const SCAN_COUNT = 500;
const PIPELINE_BATCH_SIZE = 1000;

interface ClearCacheResult {
  totalDeleted: number;
  totalScanned: number;
  duration: number;
}

const pingRedis = async (): Promise<void> => {
  try {
    if (redis.status === 'connecting' || redis.status === 'connect') {
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }

    const result = await Promise.race([
      redis.ping(),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Redis ping timeout')), 5000)
      ),
    ]);

    if (result !== 'PONG') {
      throw new Error(`Unexpected ping response: ${String(result)}`);
    }

    console.log('    Redis connected');
  } catch (error) {
    logger.error({ error }, 'Failed to connect to Redis');
    throw new Error('Unable to connect to Redis', {
      cause: error instanceof Error ? error : new Error(String(error)),
    });
  }
};

const pingDatabase = async (): Promise<void> => {
  try {
    await prisma.$connect();
    await prisma.$queryRaw`SELECT 1`;
    console.log('    Database connected');
  } catch (error) {
    logger.error({ error }, 'Failed to connect to database');
    throw new Error('Unable to connect to the database', {
      cause: error instanceof Error ? error : new Error(String(error)),
    });
  }
};

const clearCache = async (): Promise<ClearCacheResult> => {
  const startTime = Date.now();
  let cursor = '0';
  let totalDeleted = 0;
  let totalScanned = 0;
  let keysBuffer: string[] = [];

  try {
    do {
      const result = await redis.scan(
        cursor,
        'MATCH',
        '*',
        'COUNT',
        SCAN_COUNT
      );

      cursor = result[0];
      const keys = result[1];

      totalScanned += keys.length;

      if (keys.length === 0) {
        continue;
      }

      keysBuffer.push(...keys);

      if (keysBuffer.length >= PIPELINE_BATCH_SIZE || cursor === '0') {
        const deleted = await deleteBatch(keysBuffer);
        totalDeleted += deleted;
        keysBuffer = [];
      }
    } while (cursor !== '0');

    const duration = Date.now() - startTime;

    console.log('        Redis cache cleared');
    console.log(`            totalDeleted: ${totalDeleted}`);
    console.log(`            totalScanned: ${totalScanned}`);
    console.log(`            duration: ${duration}ms`);

    return { totalDeleted, totalScanned, duration };
  } catch (error) {
    logger.error(
      { error, totalDeleted, totalScanned },
      'Failed to clear Redis cache'
    );
    throw new Error(
      `Cache clearing failed after deleting ${totalDeleted} of ${totalScanned} keys`
    );
  }
};

const deleteBatch = async (keys: string[]): Promise<number> => {
  if (keys.length === 0) {
    return 0;
  }

  const pipeline = redis.pipeline();

  for (const key of keys) {
    pipeline.unlink(key);
  }

  const results = await pipeline.exec();

  if (!results) {
    return 0;
  }

  const successCount = results.filter(
    ([error, result]) => !error && result === 1
  ).length;

  return successCount;
};

const initialization = async (): Promise<void> => {
  console.log('Starting initialization...');

  await pingDatabase();
  await pingRedis();
  await clearCache();

  console.log('Initialization completed successfully\n\n\n');
};

export default initialization;
export { pingDatabase, pingRedis };
