/* eslint-disable */

import type { NextFunction, Request, Response } from 'express';
import type { RateLimiterRedis } from 'rate-limiter-flexible';
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import AppError from '@/shared/utils/api-error';
import type Redis from 'ioredis';

vi.mock('@/lib/redis', () => {
  return { default: { isMockRedis: true } };
});

vi.mock('rate-limiter-flexible', () => {
  return {
    RateLimiterRedis: class {
      consume = vi.fn().mockResolvedValue({
        remainingPoints: 1,
        msBeforeNext: 1000,
      });
      public points: number;
      public keyPrefix: string;
      public storeClient: Redis;
      public duration: number;
      public blockDuration: number;

      constructor(opts: {
        redis: Redis;
        keyPrefix: string;
        points: number;
        duration: number;
        blockDuration: number;
      }) {
        this.storeClient = opts.redis;
        this.keyPrefix = opts.keyPrefix;
        this.points = opts.points;
        this.duration = opts.duration;
        this.blockDuration = opts.blockDuration;
      }
    },
  };
});

vi.mock('@/shared/utils/api-error', () => {
  return {
    default: class AppError extends Error {
      public statusCode: string;
      constructor(message: string, statusCode: string) {
        super(message);
        this.statusCode = statusCode;
      }
    },
  };
});

import rateLimiterMiddleware, {
  apiLimiter,
  authLimiter,
} from '@/shared/middleware/rate-limit.middleware';
import ErrorCodes from '@/shared/constants/error-codes';
import createTestAccount from 'tests/helpers/auth.helper';
import request from 'tests/utils/Wrapper/request';

interface MockRequest {
  ip?: string;
  socket?: {
    remoteAddress?: string;
  };
}

const makeReq = (partial?: MockRequest): Request => {
  return {
    ip: partial?.ip ?? '1.2.3.4',
    socket: { remoteAddress: partial?.socket?.remoteAddress ?? undefined },
    ...partial,
  } as Request;
};

interface MockResponse {
  headers: Record<string, string>;
  set: ReturnType<typeof vi.fn>;
  status: ReturnType<typeof vi.fn>;
  json: ReturnType<typeof vi.fn>;
  _status?: number;
  _json?: unknown;
}

const makeRes = (): MockResponse => {
  const headers: Record<string, string> = {};
  const res: MockResponse = {
    headers,
    set: vi.fn((obj: Record<string, string>) => {
      Object.assign(headers, obj);
      return res;
    }),
    status: vi.fn((code: number) => {
      res._status = code;
      return res;
    }),
    json: vi.fn((payload: unknown) => {
      res._json = payload;
      return res;
    }),
  };
  return res;
};

describe('rateLimiterMiddleware via Mock', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    (authLimiter as any).consume = vi.fn().mockResolvedValue({
      remainingPoints: 1,
      msBeforeNext: 1000,
    });
    (apiLimiter as any).consume = vi.fn().mockResolvedValue({
      remainingPoints: 1,
      msBeforeNext: 1000,
    });
  });

  it('calls next and sets RateLimit headers on successful consume', async () => {
    const fakeLimiter = {
      points: 50,
      consume: vi.fn().mockResolvedValue({
        remainingPoints: 42,
        msBeforeNext: 5000,
      }),
    };
    const req = makeReq({ ip: '10.0.0.1' });
    const res = makeRes();
    const next = vi.fn();

    const mw = rateLimiterMiddleware(
      fakeLimiter as unknown as RateLimiterRedis
    );

    await mw(req, res as unknown as Response, next);

    expect(fakeLimiter.consume).toHaveBeenCalledWith('10.0.0.1');
    expect(res.set).toHaveBeenCalled();
    expect(res.headers['RateLimit-Limit']).toBe(String(fakeLimiter.points));
    expect(res.headers['RateLimit-Remaining']).toBe('42');
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('returns 429 with generic message when consume throws rate-limiter error', async () => {
    const genericLimiter = {
      points: 100,
      consume: vi
        .fn()
        .mockRejectedValue(
          Object.assign(new Error('Too many'), { msBeforeNext: 15000 })
        ),
    };

    const req = makeReq({ ip: '2.2.2.2' });
    const res = makeRes();
    const next = vi.fn();

    const mw = rateLimiterMiddleware(
      genericLimiter as unknown as RateLimiterRedis
    );

    await mw(req, res as unknown as Response, next);

    expect(res.set).toHaveBeenCalled();
    expect(res.headers['RateLimit-Limit']).toBe(String(genericLimiter.points));
    expect(res.headers['RateLimit-Remaining']).toBe('0');
    expect(res.headers['Retry-After']).toBe(String(Math.ceil(15000 / 1000)));

    expect(res.status).toHaveBeenCalledWith(429);
    expect(res.json).toHaveBeenCalledWith({
      code: ErrorCodes.GENERAL.API_LIMIT_EXCEEDED.code,
      message: ErrorCodes.GENERAL.API_LIMIT_EXCEEDED.message,
    });

    expect(next).not.toHaveBeenCalled();
  });

  it('returns 429 with auth-specific message when limiter equals authLimiter', async () => {
    (authLimiter as any).consume = vi.fn().mockRejectedValue(
      Object.assign(new Error('Auth too many'), {
        msBeforeNext: 15 * 60 * 1000,
      })
    );

    const req = makeReq({ ip: '8.8.8.8' });
    const res = makeRes();
    const next = vi.fn();

    const mw = rateLimiterMiddleware(
      authLimiter as unknown as RateLimiterRedis
    );

    await mw(req, res as unknown as Response, next);

    expect((authLimiter as any).consume).toHaveBeenCalledWith('8.8.8.8');

    expect(res.status).toHaveBeenCalledWith(429);

    expect(res.json).toHaveBeenCalledWith({
      code: ErrorCodes.GENERAL.API_LIMIT_EXCEEDED.code,
      message: ErrorCodes.GENERAL.AUTH_LIMIT_EXCEEDED.message,
    });

    expect(next).not.toHaveBeenCalled();
  });

  it('returns 429 with custom message when customMessage param is provided', async () => {
    const genericLimiter = {
      points: 5,
      consume: vi
        .fn()
        .mockRejectedValue(
          Object.assign(new Error('Too many'), { msBeforeNext: 2000 })
        ),
    };

    const req = makeReq();
    const res = makeRes();
    const next = vi.fn();
    const customMessage = 'Please cool down and wait a bit.';

    const mw = rateLimiterMiddleware(
      genericLimiter as unknown as RateLimiterRedis,
      customMessage
    );

    await mw(req, res as unknown as Response, next);

    expect(res.status).toHaveBeenCalledWith(429);

    expect(res.json).toHaveBeenCalledWith({
      code: ErrorCodes.GENERAL.API_LIMIT_EXCEEDED.code,
      message: customMessage,
    });
  });

  it('calls next() when limiter.consume throws an AppError instance', async () => {
    const limiter = {
      points: 10,

      consume: vi.fn().mockRejectedValue(new AppError('app-level', 401)),
    };

    const req = makeReq();
    const res = makeRes();
    const next = vi.fn();

    const mw = rateLimiterMiddleware(limiter as unknown as RateLimiterRedis);

    await mw(req, res as unknown as Response, next);

    expect(next).toHaveBeenCalledTimes(1);

    expect(res.status).not.toHaveBeenCalledWith(429);
  });

  it('logs error and calls next(error) for unexpected errors', async () => {
    const limiter = {
      points: 10,

      consume: vi.fn().mockRejectedValue(new Error('unexpected')),
    };

    const req = makeReq();
    const res = makeRes();
    const next = vi.fn();

    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);

    const mw = rateLimiterMiddleware(limiter as unknown as RateLimiterRedis);

    await mw(req, res as unknown as Response, next as NextFunction);

    expect(consoleErrorSpy).toHaveBeenCalledWith(
      'Rate limiter unexpected error:',
      expect.any(Error)
    );

    expect(next).toHaveBeenCalledWith(expect.any(Error));

    consoleErrorSpy.mockRestore();
  });
});

describe('Rate Limiting on Login', () => {
  let rateLimiterMiddleware;
  let redis;
  let AppError;
  let RateLimiterRedis;

  beforeAll(async () => {
    vi.unmock('rate-limiter-flexible');
    vi.unmock('@/shared/utils/api-error');
    vi.unmock('@/lib/redis');

    const redisModule = await import('@/lib/redis');
    redis = redisModule.default;

    const appErrorModule = await import('@/shared/utils/api-error');
    AppError = appErrorModule.default;

    const rateLimiterModule = await import('rate-limiter-flexible');
    RateLimiterRedis = rateLimiterModule.RateLimiterRedis;

    const middlewareModule = await import(
      '@/shared/middleware/rate-limit.middleware'
    );
    rateLimiterMiddleware = middlewareModule.default;
  });

  it('should return 429 after too many requests', async () => {
    const user = await createTestAccount();

    const MAX_REQUESTS = 11;
    let lastResponse;

    for (let i = 0; i < MAX_REQUESTS + 1; i++) {
      lastResponse = await request('auth.login').send({
        email: user.email,
        password: user.password,
      });
    }

    expect(lastResponse?.status).toBe(
      ErrorCodes.GENERAL.AUTH_LIMIT_EXCEEDED.statusCode
    );
    expect(lastResponse?.body.message).toBe(
      ErrorCodes.GENERAL.AUTH_LIMIT_EXCEEDED.message
    );
    expect(lastResponse?.body.code).toBe(
      ErrorCodes.GENERAL.AUTH_LIMIT_EXCEEDED.code
    );
  });
});
