import '@/config/env';

import { logger } from '@/lib/logger';
import prisma from '@/lib/prisma';
import redis from '@/lib/redis';

const SCAN_COUNT = 500;
const PIPELINE_BATCH_SIZE = 1000;

const CACHE_PATTERNS_TO_PURGE = ['user:*', 'session:*'];

interface PurgeResult {
  pattern: string;
  deleted: number;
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

    logger.info('Redis connected successfully');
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
    logger.info('Database connected successfully');
  } catch (error) {
    logger.error({ error }, 'Failed to connect to database');
    throw new Error('Unable to connect to the database', {
      cause: error instanceof Error ? error : new Error(String(error)),
    });
  }
};

const deleteBatch = async (keys: string[]): Promise<number> => {
  if (keys.length === 0) return 0;

  const pipeline = redis.pipeline();
  for (const key of keys) {
    pipeline.unlink(key);
  }

  const results = await pipeline.exec();
  if (!results) return 0;

  return results.filter(([error, result]) => !error && result === 1).length;
};

/**
 * Scans and deletes keys matching a specific pattern.
 */
const purgePattern = async (pattern: string): Promise<number> => {
  let cursor = '0';
  let totalDeleted = 0;
  let keysBuffer: string[] = [];

  try {
    do {
      const result = await redis.scan(
        cursor,
        'MATCH',
        pattern,
        'COUNT',
        SCAN_COUNT
      );

      cursor = result[0];
      const keys = result[1];

      if (keys.length > 0) {
        keysBuffer.push(...keys);
      }

      if (
        keysBuffer.length >= PIPELINE_BATCH_SIZE ||
        (cursor === '0' && keysBuffer.length > 0)
      ) {
        const deleted = await deleteBatch(keysBuffer);
        totalDeleted += deleted;
        keysBuffer = [];
      }
    } while (cursor !== '0');

    return totalDeleted;
  } catch (error) {
    logger.error({ error, pattern }, 'Failed to purge pattern');
    return totalDeleted;
  }
};

const smartPurge = async (): Promise<void> => {
  const startTime = Date.now();
  const results: PurgeResult[] = [];

  logger.info('Starting Smart Cache Purge...');

  for (const pattern of CACHE_PATTERNS_TO_PURGE) {
    const deleted = await purgePattern(pattern);
    results.push({ pattern, deleted });
  }

  const duration = Date.now() - startTime;
  const totalDeleted = results.reduce((acc, curr) => acc + curr.deleted, 0);

  logger.info(
    { results, totalDeleted, duration: `${duration}ms` },
    'Smart Cache Purge completed'
  );
};

const initialization = async (): Promise<void> => {
  logger.info('Starting system initialization...');

  await pingDatabase();
  await pingRedis();

  await smartPurge();

  logger.info('System initialization completed successfully');
};

export default initialization;
