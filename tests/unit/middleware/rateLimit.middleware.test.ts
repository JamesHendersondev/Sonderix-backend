/* eslint-disable @typescript-eslint/no-unused-vars */
import type { NextFunction, Request, Response } from 'express';
import type Redis from 'ioredis';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import AppError from '@/shared/utils/api-error';

const originalNodeEnv = process.env.NODE_ENV;
const originalGlobalPoint = process.env.GLOBAL_POINT;
const originalAuthPoint = process.env.AUTH_POINT;
const originalIdentityPoint = process.env.IDENTITY_POINT;
const originalSensitivePoint = process.env.SENSITIVE_POINT;

let mockConsumeImpl = vi.fn();

vi.mock('@/lib/redis', () => {
  return {
    default: {
      isMockRedis: true,
    } as unknown as Redis,
  };
});

vi.mock('@/config/env', () => {
  return {
    env: {
      NODE_ENV: 'test',
      GLOBAL_POINT: 6,
      AUTH_POINT: 5,
      IDENTITY_POINT: 4,
      SENSITIVE_POINT: 3,
    },
  };
});

vi.mock('rate-limiter-flexible', () => {
  return {
    RateLimiterRedis: class MockRateLimiterRedis {
      public points: number;
      public keyPrefix: string;
      public storeClient: Redis;
      public duration: number;
      public blockDuration: number;

      constructor(opts: {
        storeClient: Redis;
        keyPrefix: string;
        points: number;
        duration: number;
        blockDuration: number;
      }) {
        this.storeClient = opts.storeClient;
        this.keyPrefix = opts.keyPrefix;
        this.points = opts.points;
        this.duration = opts.duration;
        this.blockDuration = opts.blockDuration;
      }

      consume(...args: unknown[]): ReturnType<typeof mockConsumeImpl> {
        return mockConsumeImpl(...args);
      }
    },
  };
});

vi.mock('@/shared/utils/api-error', () => {
  return {
    default: class AppError extends Error {
      public statusCode: number;
      public code?: string;
      public isOperational: boolean;
      constructor(options: {
        message: string;
        statusCode: number;
        code?: string;
        isOperational?: boolean;
      }) {
        super(options.message);
        this.statusCode = options.statusCode;
        this.code = options.code;
        this.isOperational = options.isOperational ?? true;
      }
    },
  };
});

import ErrorCodes from '@/shared/constants/error-codes';
import rateLimiterMiddleware from '@/shared/middleware/rate-limit.middleware';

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

describe('rateLimiterMiddleware', () => {
  beforeAll(() => {
    mockConsumeImpl = vi.fn();

    process.env.NODE_ENV = 'test';
    process.env.GLOBAL_POINT = '6';
    process.env.AUTH_POINT = '5';
    process.env.IDENTITY_POINT = '4';
    process.env.SENSITIVE_POINT = '3';
  });

  afterAll(() => {
    if (originalNodeEnv !== undefined) {
      process.env.NODE_ENV = originalNodeEnv;
    }
    if (originalAuthPoint !== undefined) {
      process.env.AUTH_POINT = originalAuthPoint;
    } else {
      delete process.env.AUTH_POINT;
    }
    if (originalGlobalPoint !== undefined) {
      process.env.GLOBAL_POINT = originalGlobalPoint;
    } else {
      delete process.env.GLOBAL_POINT;
    }
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockConsumeImpl.mockResolvedValue({
      remainingPoints: 1,
      msBeforeNext: 1000,
    });
  });

  afterEach(() => {
    mockConsumeImpl.mockClear();
  });

  describe('globalLimiter', () => {
    it('calls next and sets RateLimit headers on successful consume', async () => {
      mockConsumeImpl.mockResolvedValue({
        remainingPoints: 42,
        msBeforeNext: 5000,
      });

      const req = makeReq({ ip: '10.0.0.1' });
      const res = makeRes();
      const next = vi.fn();

      const mw = rateLimiterMiddleware('global');

      await mw(req, res as unknown as Response, next);

      expect(mockConsumeImpl).toHaveBeenCalledWith('ip:10.0.0.1');
      expect(res.set).toHaveBeenCalled();
      expect(res.headers['RateLimit-Limit']).toBe('6');
      expect(res.headers['RateLimit-Remaining']).toBe('42');
      expect(next).toHaveBeenCalledTimes(1);
      expect(next).toHaveBeenCalledWith();
    });

    it('calls next with AppError when rate limit is exceeded', async () => {
      mockConsumeImpl.mockRejectedValue({
        remainingPoints: 0,
        msBeforeNext: 15000,
        consumedPoints: 101,
        isFirstInDuration: false,
      });

      const req = makeReq({ ip: '2.2.2.2' });
      const res = makeRes();
      const next = vi.fn();

      const mw = rateLimiterMiddleware('global');

      await mw(req, res as unknown as Response, next);

      expect(res.set).toHaveBeenCalled();
      expect(res.headers['RateLimit-Limit']).toBe('6');
      expect(res.headers['RateLimit-Remaining']).toBe('0');
      expect(res.headers['Retry-After']).toBe('15');

      expect(next).toHaveBeenCalledWith(expect.any(AppError));
      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          message: ErrorCodes.GENERAL.RATE_LIMIT_EXCEEDED.message,
          statusCode: ErrorCodes.GENERAL.RATE_LIMIT_EXCEEDED.statusCode,
          code: ErrorCodes.GENERAL.RATE_LIMIT_EXCEEDED.code,
          isOperational: true,
        })
      );

      expect(res.status).not.toHaveBeenCalled();
      expect(res.json).not.toHaveBeenCalled();
    });

    it('uses custom message when provided', async () => {
      mockConsumeImpl.mockRejectedValue({
        remainingPoints: 0,
        msBeforeNext: 2000,
        consumedPoints: 6,
        isFirstInDuration: false,
      });

      const req = makeReq();
      const res = makeRes();
      const next = vi.fn();
      const customMessage = 'Please cool down and wait a bit.';

      const mw = rateLimiterMiddleware('global', customMessage);

      await mw(req, res as unknown as Response, next);

      expect(next).toHaveBeenCalledWith(expect.any(AppError));
      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          message: customMessage,
          statusCode: ErrorCodes.GENERAL.RATE_LIMIT_EXCEEDED.statusCode,
          code: ErrorCodes.GENERAL.RATE_LIMIT_EXCEEDED.code,
        })
      );

      expect(res.status).not.toHaveBeenCalled();
      expect(res.json).not.toHaveBeenCalled();
    });
  });
  describe('authLimiter', () => {
    it('calls next and sets RateLimit headers on successful consume', async () => {
      mockConsumeImpl.mockResolvedValue({
        remainingPoints: 5,
        msBeforeNext: 3000,
      });

      const req = makeReq({ ip: '8.8.8.8' });
      const res = makeRes();
      const next = vi.fn();

      const mw = rateLimiterMiddleware('auth');

      await mw(req, res as unknown as Response, next);

      expect(mockConsumeImpl).toHaveBeenCalledWith('ip:8.8.8.8');
      expect(res.set).toHaveBeenCalled();
      expect(res.headers['RateLimit-Limit']).toBe('10');
      expect(res.headers['RateLimit-Remaining']).toBe('5');
      expect(next).toHaveBeenCalledTimes(1);
      expect(next).toHaveBeenCalledWith();
    });

    it('calls next with AppError using auth-specific message when rate limit is exceeded', async () => {
      mockConsumeImpl.mockRejectedValue({
        remainingPoints: 0,
        msBeforeNext: 15 * 60 * 1000,
        consumedPoints: 11,
        isFirstInDuration: false,
      });

      const req = makeReq({ ip: '8.8.8.8' });
      const res = makeRes();
      const next = vi.fn();

      const mw = rateLimiterMiddleware('auth');

      await mw(req, res as unknown as Response, next);

      expect(mockConsumeImpl).toHaveBeenCalledWith('ip:8.8.8.8');

      expect(next).toHaveBeenCalledWith(expect.any(AppError));
      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          message: ErrorCodes.GENERAL.RATE_LIMIT_EXCEEDED.message,
          statusCode: ErrorCodes.GENERAL.RATE_LIMIT_EXCEEDED.statusCode,
          code: ErrorCodes.GENERAL.RATE_LIMIT_EXCEEDED.code,
          isOperational: true,
        })
      );

      expect(res.status).not.toHaveBeenCalled();
      expect(res.json).not.toHaveBeenCalled();
    });

    it('uses custom message when provided for auth limiter', async () => {
      mockConsumeImpl.mockRejectedValue({
        remainingPoints: 0,
        msBeforeNext: 900000,
        consumedPoints: 11,
        isFirstInDuration: false,
      });

      const req = makeReq();
      const res = makeRes();
      const next = vi.fn();
      const customMessage = 'Too many authentication attempts.';

      const mw = rateLimiterMiddleware('auth', customMessage);

      await mw(req, res as unknown as Response, next);

      expect(next).toHaveBeenCalledWith(expect.any(AppError));
      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          message: customMessage,
          statusCode: ErrorCodes.GENERAL.RATE_LIMIT_EXCEEDED.statusCode,
          code: ErrorCodes.GENERAL.RATE_LIMIT_EXCEEDED.code,
        })
      );
    });
  });
  describe('Error handling', () => {
    it('calls next() when consume throws an AppError instance', async () => {
      const appError = new AppError({
        message: 'app-level error',
        statusCode: 401,
      });

      mockConsumeImpl.mockRejectedValue(appError);

      const req = makeReq();
      const res = makeRes();
      const next = vi.fn();

      const mw = rateLimiterMiddleware('global');

      await mw(req, res as unknown as Response, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(next).toHaveBeenCalledWith(appError);

      expect(res.status).not.toHaveBeenCalled();
    });

    it('logs error and calls next(error) for unexpected errors', async () => {
      const unexpectedError = new Error('unexpected');
      mockConsumeImpl.mockRejectedValue(unexpectedError);

      const req = makeReq();
      const res = makeRes();
      const next = vi.fn();

      const consoleErrorSpy = vi
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);

      const mw = rateLimiterMiddleware('global');

      await mw(req, res as unknown as Response, next as NextFunction);

      expect(consoleErrorSpy).toHaveBeenCalledWith(
        'Rate limiter unexpected error:',
        unexpectedError
      );

      expect(next).toHaveBeenCalledWith(unexpectedError);

      consoleErrorSpy.mockRestore();
    });
  });

  describe('IP address handling', () => {
    it('uses req.ip when available', async () => {
      mockConsumeImpl.mockResolvedValue({
        remainingPoints: 1,
        msBeforeNext: 1000,
      });

      const req = makeReq({ ip: '1.2.3.4' });
      const res = makeRes();
      const next = vi.fn();

      const mw = rateLimiterMiddleware('global');

      await mw(req, res as unknown as Response, next);

      expect(mockConsumeImpl).toHaveBeenCalledWith('ip:1.2.3.4');
    });

    it('falls back to socket.remoteAddress when req.ip is not available', async () => {
      mockConsumeImpl.mockResolvedValue({
        remainingPoints: 1,
        msBeforeNext: 1000,
      });

      const req = makeReq({
        ip: undefined,
        socket: { remoteAddress: '5.6.7.8' },
      });
      const res = makeRes();
      const next = vi.fn();

      const mw = rateLimiterMiddleware('global');

      await mw(req, res as unknown as Response, next);

      expect(mockConsumeImpl).toHaveBeenCalledWith('ip:5.6.7.8');
    });

    it('uses "unknown" when neither ip nor remoteAddress is available', async () => {
      mockConsumeImpl.mockResolvedValue({
        remainingPoints: 1,
        msBeforeNext: 1000,
      });

      const req = makeReq({
        ip: undefined,
        socket: { remoteAddress: undefined },
      });
      const res = makeRes();
      const next = vi.fn();

      const mw = rateLimiterMiddleware('global');

      await mw(req, res as unknown as Response, next);

      expect(mockConsumeImpl).toHaveBeenCalledWith('ip:unknown');
    });
  });
});
