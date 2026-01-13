import type { NextFunction, Request, Response } from 'express';
import type { RateLimiterRedis, RateLimiterRes } from 'rate-limiter-flexible';

import limiters from '@/lib/rate-limiters';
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

    let _limiter: RateLimiterRedis;
    const limiter = limiters();

    switch (limiterType) {
      case 'global':
        _limiter = limiter.global;
        break;
      case 'auth':
        _limiter = limiter.auth;
        break;
      case 'identity':
        _limiter = limiter.identity;
        break;
      case 'sensitive':
        _limiter = limiter.sensitive;
        break;
      default:
        _limiter = limiter.global;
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
