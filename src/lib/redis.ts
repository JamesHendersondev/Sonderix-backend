import IORedis from 'ioredis';
import { logger } from '@/lib/logger';
import { env } from '@/config/env';

const redis = new IORedis(env.REDIS_URL as string, {
  maxRetriesPerRequest: null,
});

redis.on('connect', () => {
  logger.info('Redis connected');
});
redis.on('error', (err) => {
  logger.error(err, 'Redis error');
});

export default redis;
