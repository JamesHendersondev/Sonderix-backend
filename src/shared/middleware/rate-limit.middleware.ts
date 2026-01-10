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

type LimiterType = 'global' | 'auth' | 'identity' | 'sensitive';

const rateLimiterMiddleware = (
  limiterType: LimiterType,
  customMessage?: string
) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (limiterType === 'sensitive' || limiterType === 'identity') {
      if (!req.user) {
        throw new AppError({
          message: ErrorCodes.GENERAL.UNAUTHORIZED.message,
          statusCode: ErrorCodes.GENERAL.UNAUTHORIZED.statusCode,
          isOperational: true,
          code: ErrorCodes.GENERAL.UNAUTHORIZED.code,
        });
      }
    }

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

    let _limiter: RateLimiterRedis;

    switch (limiterType) {
      case 'global':
        _limiter = globalLimiter;
        break;
      case 'auth':
        _limiter = authLimiter;
        break;
      case 'identity':
        _limiter = identityLimiter;
        break;
      case 'sensitive':
        _limiter = sensitiveLimiter;
        break;
      default:
        _limiter = globalLimiter;
    }

    try {
      let key: string;

      if (
        (limiterType === 'sensitive' || limiterType === 'identity') &&
        req.user &&
        'userId' in req.user &&
        typeof req.user.userId === 'string'
      ) {
        key = `user:${req.user.userId}`;
      } else {
        const ip = req.ip || req.socket.remoteAddress || 'unknown';
        key = `ip:${ip}`;
      }

      const rateLimiterRes: RateLimiterRes = await _limiter.consume(key);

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

        const errorCode = ErrorCodes.GENERAL.RATE_LIMIT_EXCEEDED;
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
