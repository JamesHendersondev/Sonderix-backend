import type { NextFunction, Request, Response } from 'express';

import { logger } from '@/lib/logger';
import redis from '@/lib/redis';

const IDEMPOTENCY_TTL = 86_400;

const idempotencyMiddleware = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const idempotencyKey = req.get('Idempotency-Key');

  if (!idempotencyKey) {
    return next();
  }

  const user = req.user as { userId: string } | undefined;
  const identifier = user?.userId || req.ip || 'unknown';

  const key = `idempotency:${identifier}:${req.path}:${idempotencyKey}`;

  try {
    const cachedResponse = await redis.get(key);

    if (cachedResponse) {
      const { status, body } = JSON.parse(cachedResponse) as {
        status: number;
        body: unknown;
      };

      res.set('X-Cache', 'HIT');
      return res.status(status).json(body);
    }
  } catch (error) {
    logger.error({ error }, 'Redis error in idempotency middleware');

    return next();
  }

  const originalJson = res.json;

  res.json = function (body: unknown) {
    if (res.statusCode < 500) {
      const cacheValue = JSON.stringify({
        status: res.statusCode,
        body,
      });

      redis.setex(key, IDEMPOTENCY_TTL, cacheValue).catch((err: unknown) => {
        logger.error({ err }, 'Failed to cache idempotent response');
      });
    }

    return originalJson.call(this, body);
  };

  next();
};

export default idempotencyMiddleware;
