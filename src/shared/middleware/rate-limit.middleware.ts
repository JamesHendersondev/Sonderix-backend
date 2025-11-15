import type { NextFunction, Request, Response } from 'express';
import type { RateLimiterRes } from 'rate-limiter-flexible';
import { RateLimiterRedis } from 'rate-limiter-flexible';

import redis from '@/lib/redis';
import ErrorCodes from '@/shared/constants/error-codes';
import AppError from '@/shared/utils/api-error';

const authLimiter = new RateLimiterRedis({
  storeClient: redis,
  keyPrefix: 'auth_fail',
  points: 10,
  duration: 15 * 60,
  blockDuration: 15 * 60,
});

const apiLimiter = new RateLimiterRedis({
  storeClient: redis,
  keyPrefix: 'api_general',
  points: 100,
  duration: 15 * 60,
  blockDuration: 0,
});

interface RateLimiterError {
  msBeforeNext: number;
  remainingPoints: number;
  consumedPoints: number;
  isFirstInDuration: boolean;
}

const isRateLimiterError = (error: unknown): error is RateLimiterError => {
  return (
    typeof error === 'object' &&
    error !== null &&
    'msBeforeNext' in error &&
    'remainingPoints' in error &&
    'consumedPoints' in error &&
    typeof (error as RateLimiterError).msBeforeNext === 'number'
  );
};

const rateLimiterMiddleware = (
  limiter: RateLimiterRedis,
  customMessage?: string
) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ip = req.ip || req.socket.remoteAddress || 'unknown';

      const rateLimiterRes: RateLimiterRes = await limiter.consume(ip);

      res.set({
        'RateLimit-Limit': limiter.points.toString(),
        'RateLimit-Remaining': rateLimiterRes.remainingPoints.toString(),
        'RateLimit-Reset': new Date(
          Date.now() + rateLimiterRes.msBeforeNext
        ).toISOString(),
      });

      next();
    } catch (error) {
      if (isRateLimiterError(error)) {
        const retryAfter = Math.ceil(error.msBeforeNext / 1000);

        res.set({
          'RateLimit-Limit': limiter.points.toString(),
          'RateLimit-Remaining': '0',
          'RateLimit-Reset': new Date(
            Date.now() + error.msBeforeNext
          ).toISOString(),
          'Retry-After': retryAfter.toString(),
        });

        const errorCode =
          limiter === authLimiter
            ? ErrorCodes.GENERAL.AUTH_LIMIT_EXCEEDED
            : ErrorCodes.GENERAL.API_LIMIT_EXCEEDED;

        const message = customMessage || errorCode.message;

        return next(
          new AppError({
            message,
            statusCode: errorCode.statusCode,
            code: errorCode.code,
            isOperational: true,
          })
        );
      }

      if (error instanceof AppError) {
        return next(error);
      }

      console.error('Rate limiter unexpected error:', error);
      return next(error);
    }
  };
};

export default rateLimiterMiddleware;

export { apiLimiter, authLimiter };
