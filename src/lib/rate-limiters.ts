import { RateLimiterRedis } from 'rate-limiter-flexible';

import { env } from '@/config/env';
import redis from '@/lib/redis';

const limiters = (): {
  global: RateLimiterRedis;
  auth: RateLimiterRedis;
  identity: RateLimiterRedis;
  sensitive: RateLimiterRedis;
} => {
  const globalLimiterPoint =
    env.NODE_ENV === 'test' && process.env.GLOBAL_POINT !== undefined
      ? process.env.GLOBAL_POINT
      : env.GLOBAL_POINT;
  const authLimiterPoint =
    env.NODE_ENV === 'test' && process.env.AUTH_POINT !== undefined
      ? process.env.AUTH_POINT
      : env.AUTH_POINT;
  const identityLimiterPoint =
    env.NODE_ENV === 'test' && process.env.IDENTITY_POINT !== undefined
      ? process.env.IDENTITY_POINT
      : env.IDENTITY_POINT;
  const sensitiveLimiterPoint =
    env.NODE_ENV === 'test' && process.env.SENSITIVE_POINT !== undefined
      ? process.env.SENSITIVE_POINT
      : env.SENSITIVE_POINT;

  const globalLimiter = new RateLimiterRedis({
    storeClient: redis,
    keyPrefix: 'global_tier',
    points: Number(globalLimiterPoint),
    duration: 15 * 60,
    blockDuration: 0,
  });

  const authLimiter = new RateLimiterRedis({
    storeClient: redis,
    keyPrefix: 'auth_tier',
    points: Number(authLimiterPoint),
    duration: 15 * 60,
    blockDuration: 15 * 60,
  });

  const identityLimiter = new RateLimiterRedis({
    storeClient: redis,
    keyPrefix: 'identity_tier',
    points: Number(identityLimiterPoint),
    duration: 15 * 60,
    blockDuration: 0,
  });

  const sensitiveLimiter = new RateLimiterRedis({
    storeClient: redis,
    keyPrefix: 'sensitive_tier',
    points: Number(sensitiveLimiterPoint),
    duration: 15 * 60,
    blockDuration: 15 * 60,
  });

  return {
    global: globalLimiter,
    auth: authLimiter,
    identity: identityLimiter,
    sensitive: sensitiveLimiter,
  };
};

export default limiters;
