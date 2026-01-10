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

  const path = req.originalUrl.split('?')[0];

  const user = req.user as { userId: string } | undefined;
  let identifier = user?.userId;

  if (!identifier) {
    const rawIp = req.ip || req.socket.remoteAddress || 'unknown';
    identifier =
      rawIp === '::1' || rawIp === '::ffff:127.0.0.1' ? '127.0.0.1' : rawIp;
  }

  const key = `idempotency:${identifier}:${path}:${idempotencyKey}`;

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

  const originalJson = res.json.bind(res);

  res.json = (body: unknown) => {
    if (res.statusCode >= 200 && res.statusCode < 500) {
      const cacheValue = JSON.stringify({
        status: res.statusCode,
        body,
      });

      redis.setex(key, IDEMPOTENCY_TTL, cacheValue).catch((err: unknown) => {
        logger.error({ err, key }, 'Failed to cache idempotent response');
      });
    }

    return originalJson(body);
  };

  next();
};

export default idempotencyMiddleware;
