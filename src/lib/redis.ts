import { env } from '@/config/env';
import { logger } from '@/lib/logger';
import IORedis from 'ioredis';

const redisUrl = env.REDIS_URL as string;
const useTLS =
  redisUrl.startsWith('rediss://') || redisUrl.includes('upstash.io');

const redis = new IORedis(redisUrl, {
  maxRetriesPerRequest: 3,
  enableReadyCheck: true,
  connectTimeout: 10000,
  commandTimeout: 5000,
  lazyConnect: false,
  retryStrategy(times) {
    if (times > 3) {
      return null;
    }
    return Math.min(times * 50, 2000);
  },
  tls: useTLS ? { rejectUnauthorized: false } : undefined,
});

redis.on('error', (err) => {
  logger.error({ err: err.message }, 'Redis error');
});

export default redis;
