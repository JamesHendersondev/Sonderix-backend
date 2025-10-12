import redis from '@/lib/redis';
import { logger } from '@/lib/logger';

const SESSION_KEY_PATTERN = 'session:*';
const SCAN_COUNT = 500;

const clearCache = async (): Promise<void> => {
  let cursor = '0';
  let totalDeleted = 0;

  do {
    const [nextCursor, keys] = await redis.scan(
      cursor,
      'MATCH',
      SESSION_KEY_PATTERN,
      'COUNT',
      SCAN_COUNT
    );

    cursor = nextCursor;

    if (keys.length === 0) {
      continue;
    }

    const pipeline = redis.pipeline();
    for (const key of keys) {
      pipeline.unlink(key);
    }

    const results = await pipeline.exec();

    if (results) {
      totalDeleted += results.filter(
        ([error, result]) => !error && typeof result === 'number'
      ).length;
    }
  } while (cursor !== '0');

  logger.info({ totalDeleted }, 'Cleared session cache entries from Redis');
};

export { clearCache };
