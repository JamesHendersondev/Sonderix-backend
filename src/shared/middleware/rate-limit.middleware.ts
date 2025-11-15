import type { NextFunction, Request, Response } from 'express';
import type { RateLimiterRes } from 'rate-limiter-flexible';
import { RateLimiterRedis } from 'rate-limiter-flexible';

import { env } from '@/config/env';
import redis from '@/lib/redis';
import ErrorCodes from '@/shared/constants/error-codes';
import AppError from '@/shared/utils/api-error';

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

type limiterType = 'apiLimiter' | 'authLimiter';

const rateLimiterMiddleware = (
  limiter: limiterType,
  customMessage?: string
) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    const authLimiterPoints = env.AUTH_POINT
      ? env.NODE_ENV === 'test'
        ? process.env.AUTH_POINT !== undefined
          ? Number(process.env.AUTH_POINT)
          : env.AUTH_POINT
        : env.AUTH_POINT
      : env.NODE_ENV === 'test'
        ? process.env.AUTH_POINT !== undefined
          ? Number(process.env.AUTH_POINT)
          : 10
        : 10;

    const apiLimiterPoints = env.API_POINT
      ? env.NODE_ENV === 'test'
        ? process.env.API_POINT
          ? Number(process.env.API_POINT)
          : env.API_POINT
        : env.API_POINT
      : env.NODE_ENV === 'test'
        ? process.env.API_POINT
          ? Number(process.env.API_POINT)
          : 100
        : 100;

    const authLimiter = new RateLimiterRedis({
      storeClient: redis,
      keyPrefix: 'auth_fail',
      points: authLimiterPoints,
      duration: 15 * 60,
      blockDuration: 15 * 60,
    });

    const apiLimiter = new RateLimiterRedis({
      storeClient: redis,
      keyPrefix: 'api_general',
      points: apiLimiterPoints,
      duration: 15 * 60,
      blockDuration: 0,
    });

    const _limiter = limiter === 'apiLimiter' ? apiLimiter : authLimiter;

    try {
      const ip = req.ip || req.socket.remoteAddress || 'unknown';

      const rateLimiterRes: RateLimiterRes = await _limiter.consume(ip);

      res.set({
        'RateLimit-Limit': _limiter.points.toString(),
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
          'RateLimit-Limit': _limiter.points.toString(),
          'RateLimit-Remaining': '0',
          'RateLimit-Reset': new Date(
            Date.now() + error.msBeforeNext
          ).toISOString(),
          'Retry-After': retryAfter.toString(),
        });

        const errorCode =
          _limiter === authLimiter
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
