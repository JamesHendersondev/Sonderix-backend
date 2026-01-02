import type { NextFunction, Request, Response } from 'express';
import type Redis from 'ioredis';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import AppError from '@/shared/utils/api-error';

const originalEnv = {
  NODE_ENV: process.env.NODE_ENV,
  GLOBAL_POINT: process.env.GLOBAL_POINT,
  AUTH_POINT: process.env.AUTH_POINT,
  IDENTITY_POINT: process.env.IDENTITY_POINT,
  SENSITIVE_POINT: process.env.SENSITIVE_POINT,
};

const mockConsumeImpl = vi.fn();

vi.mock('@/lib/redis', () => ({
  default: { isMockRedis: true } as unknown as Redis,
}));

vi.mock('@/config/env', () => ({
  env: {
    NODE_ENV: 'test',
    GLOBAL_POINT: 1000,
    AUTH_POINT: 10,
    IDENTITY_POINT: 50,
    SENSITIVE_POINT: 5,
  },
}));

vi.mock('rate-limiter-flexible', () => ({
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
}));

vi.mock('@/shared/utils/api-error', () => ({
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
}));

import ErrorCodes from '@/shared/constants/error-codes';
import rateLimiterMiddleware from '@/shared/middleware/rate-limit.middleware';

const makeReq = (partial?: {
  ip?: string;
  socket?: { remoteAddress?: string };
  user?: { userId: string };
}): Request =>
  ({
    ip: partial?.ip ?? '1.2.3.4',
    socket: { remoteAddress: partial?.socket?.remoteAddress },
    user: partial?.user,
    ...partial,
  }) as Request;

const makeRes = () => {
  const headers: Record<string, string> = {};
  const res = {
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
    _status: undefined as number | undefined,
    _json: undefined as unknown,
  };
  return res;
};

describe('rateLimiterMiddleware', () => {
  beforeAll(() => {
    process.env.NODE_ENV = 'test';
    process.env.GLOBAL_POINT = '1000';
    process.env.AUTH_POINT = '10';
    process.env.IDENTITY_POINT = '50';
    process.env.SENSITIVE_POINT = '5';
  });

  afterAll(() => {
    if (originalEnv.NODE_ENV !== undefined) {
      process.env.NODE_ENV = originalEnv.NODE_ENV;
    }
    if (originalEnv.GLOBAL_POINT !== undefined) {
      process.env.GLOBAL_POINT = originalEnv.GLOBAL_POINT;
    } else {
      delete process.env.GLOBAL_POINT;
    }
    if (originalEnv.AUTH_POINT !== undefined) {
      process.env.AUTH_POINT = originalEnv.AUTH_POINT;
    } else {
      delete process.env.AUTH_POINT;
    }
    if (originalEnv.IDENTITY_POINT !== undefined) {
      process.env.IDENTITY_POINT = originalEnv.IDENTITY_POINT;
    } else {
      delete process.env.IDENTITY_POINT;
    }
    if (originalEnv.SENSITIVE_POINT !== undefined) {
      process.env.SENSITIVE_POINT = originalEnv.SENSITIVE_POINT;
    } else {
      delete process.env.SENSITIVE_POINT;
    }
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockConsumeImpl.mockResolvedValue({
      remainingPoints: 1,
      msBeforeNext: 1000,
    });
  });

  describe('globalLimiter', () => {
    it('allows request when under limit', async () => {
      mockConsumeImpl.mockResolvedValue({
        remainingPoints: 42,
        msBeforeNext: 5000,
      });

      const req = makeReq({ ip: '10.0.0.1' });
      const res = makeRes();
      const next = vi.fn();

      await rateLimiterMiddleware('global')(
        req,
        res as unknown as Response,
        next
      );

      expect(mockConsumeImpl).toHaveBeenCalledWith('ip:10.0.0.1');
      expect(res.headers['RateLimit-Limit']).toBe('1000');
      expect(res.headers['RateLimit-Remaining']).toBe('42');
      expect(next).toHaveBeenCalledWith();
    });

    it('blocks request when limit exceeded', async () => {
      mockConsumeImpl.mockRejectedValue({
        remainingPoints: 0,
        msBeforeNext: 15000,
        consumedPoints: 1001,
        isFirstInDuration: false,
      });

      const req = makeReq({ ip: '2.2.2.2' });
      const res = makeRes();
      const next = vi.fn();

      await rateLimiterMiddleware('global')(
        req,
        res as unknown as Response,
        next
      );

      expect(res.headers['RateLimit-Limit']).toBe('1000');
      expect(res.headers['RateLimit-Remaining']).toBe('0');
      expect(res.headers['Retry-After']).toBe('15');
      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: ErrorCodes.GENERAL.RATE_LIMIT_EXCEEDED.statusCode,
          code: ErrorCodes.GENERAL.RATE_LIMIT_EXCEEDED.code,
        })
      );
    });

    it('uses custom error message', async () => {
      mockConsumeImpl.mockRejectedValue({
        remainingPoints: 0,
        msBeforeNext: 2000,
        consumedPoints: 1001,
        isFirstInDuration: false,
      });

      const req = makeReq();
      const res = makeRes();
      const next = vi.fn();

      await rateLimiterMiddleware('global', 'Custom message')(
        req,
        res as unknown as Response,
        next
      );

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'Custom message' })
      );
    });

    it('uses ip from req.ip', async () => {
      const req = makeReq({ ip: '1.2.3.4' });
      const res = makeRes();
      const next = vi.fn();

      await rateLimiterMiddleware('global')(
        req,
        res as unknown as Response,
        next
      );

      expect(mockConsumeImpl).toHaveBeenCalledWith('ip:1.2.3.4');
    });

    it('falls back to socket.remoteAddress', async () => {
      const req = makeReq({
        ip: undefined,
        socket: { remoteAddress: '5.6.7.8' },
      });
      const res = makeRes();
      const next = vi.fn();

      await rateLimiterMiddleware('global')(
        req,
        res as unknown as Response,
        next
      );

      expect(mockConsumeImpl).toHaveBeenCalledWith('ip:5.6.7.8');
    });

    it('uses unknown when no ip available', async () => {
      const req = makeReq({
        ip: undefined,
        socket: { remoteAddress: undefined },
      });
      const res = makeRes();
      const next = vi.fn();

      await rateLimiterMiddleware('global')(
        req,
        res as unknown as Response,
        next
      );

      expect(mockConsumeImpl).toHaveBeenCalledWith('ip:unknown');
    });
  });

  describe('authLimiter', () => {
    it('allows request when under limit', async () => {
      mockConsumeImpl.mockResolvedValue({
        remainingPoints: 5,
        msBeforeNext: 3000,
      });

      const req = makeReq({ ip: '8.8.8.8' });
      const res = makeRes();
      const next = vi.fn();

      await rateLimiterMiddleware('auth')(
        req,
        res as unknown as Response,
        next
      );

      expect(mockConsumeImpl).toHaveBeenCalledWith('ip:8.8.8.8');
      expect(res.headers['RateLimit-Limit']).toBe('10');
      expect(res.headers['RateLimit-Remaining']).toBe('5');
      expect(next).toHaveBeenCalledWith();
    });

    it('blocks request when limit exceeded', async () => {
      mockConsumeImpl.mockRejectedValue({
        remainingPoints: 0,
        msBeforeNext: 900000,
        consumedPoints: 11,
        isFirstInDuration: false,
      });

      const req = makeReq({ ip: '8.8.8.8' });
      const res = makeRes();
      const next = vi.fn();

      await rateLimiterMiddleware('auth')(
        req,
        res as unknown as Response,
        next
      );

      expect(res.headers['RateLimit-Limit']).toBe('10');
      expect(res.headers['RateLimit-Remaining']).toBe('0');
      expect(res.headers['Retry-After']).toBe('900');
      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: ErrorCodes.GENERAL.RATE_LIMIT_EXCEEDED.statusCode,
        })
      );
    });

    it('uses custom error message', async () => {
      mockConsumeImpl.mockRejectedValue({
        remainingPoints: 0,
        msBeforeNext: 900000,
        consumedPoints: 11,
        isFirstInDuration: false,
      });

      const req = makeReq();
      const res = makeRes();
      const next = vi.fn();

      await rateLimiterMiddleware('auth', 'Too many auth attempts')(
        req,
        res as unknown as Response,
        next
      );

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'Too many auth attempts' })
      );
    });
  });

  describe('identityLimiter', () => {
    it('throws unauthorized when no user', async () => {
      const req = makeReq({ ip: '1.2.3.4' });
      const res = makeRes();
      const next = vi.fn();

      await expect(
        rateLimiterMiddleware('identity')(req, res as unknown as Response, next)
      ).rejects.toThrow(AppError);

      try {
        await rateLimiterMiddleware('identity')(
          req,
          res as unknown as Response,
          next
        );
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).statusCode).toBe(
          ErrorCodes.GENERAL.UNAUTHORIZED.statusCode
        );
        expect((error as AppError).code).toBe(
          ErrorCodes.GENERAL.UNAUTHORIZED.code
        );
      }
    });

    it('allows request when under limit with user', async () => {
      mockConsumeImpl.mockResolvedValue({
        remainingPoints: 25,
        msBeforeNext: 4000,
      });

      const req = makeReq({ user: { userId: 'user123' } });
      const res = makeRes();
      const next = vi.fn();

      await rateLimiterMiddleware('identity')(
        req,
        res as unknown as Response,
        next
      );

      expect(mockConsumeImpl).toHaveBeenCalledWith('user:user123');
      expect(res.headers['RateLimit-Limit']).toBe('50');
      expect(res.headers['RateLimit-Remaining']).toBe('25');
      expect(next).toHaveBeenCalledWith();
    });

    it('blocks request when limit exceeded', async () => {
      mockConsumeImpl.mockRejectedValue({
        remainingPoints: 0,
        msBeforeNext: 600000,
        consumedPoints: 51,
        isFirstInDuration: false,
      });

      const req = makeReq({ user: { userId: 'user123' } });
      const res = makeRes();
      const next = vi.fn();

      await rateLimiterMiddleware('identity')(
        req,
        res as unknown as Response,
        next
      );

      expect(res.headers['RateLimit-Limit']).toBe('50');
      expect(res.headers['RateLimit-Remaining']).toBe('0');
      expect(res.headers['Retry-After']).toBe('600');
      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: ErrorCodes.GENERAL.RATE_LIMIT_EXCEEDED.statusCode,
        })
      );
    });
  });

  describe('sensitiveLimiter', () => {
    it('throws unauthorized when no user', async () => {
      const req = makeReq({ ip: '1.2.3.4' });
      const res = makeRes();
      const next = vi.fn();

      await expect(
        rateLimiterMiddleware('sensitive')(
          req,
          res as unknown as Response,
          next
        )
      ).rejects.toThrow(AppError);

      try {
        await rateLimiterMiddleware('sensitive')(
          req,
          res as unknown as Response,
          next
        );
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).statusCode).toBe(
          ErrorCodes.GENERAL.UNAUTHORIZED.statusCode
        );
        expect((error as AppError).code).toBe(
          ErrorCodes.GENERAL.UNAUTHORIZED.code
        );
      }
    });

    it('allows request when under limit with user', async () => {
      mockConsumeImpl.mockResolvedValue({
        remainingPoints: 3,
        msBeforeNext: 2000,
      });

      const req = makeReq({ user: { userId: 'user456' } });
      const res = makeRes();
      const next = vi.fn();

      await rateLimiterMiddleware('sensitive')(
        req,
        res as unknown as Response,
        next
      );

      expect(mockConsumeImpl).toHaveBeenCalledWith('user:user456');
      expect(res.headers['RateLimit-Limit']).toBe('5');
      expect(res.headers['RateLimit-Remaining']).toBe('3');
      expect(next).toHaveBeenCalledWith();
    });

    it('blocks request when limit exceeded', async () => {
      mockConsumeImpl.mockRejectedValue({
        remainingPoints: 0,
        msBeforeNext: 900000,
        consumedPoints: 6,
        isFirstInDuration: false,
      });

      const req = makeReq({ user: { userId: 'user456' } });
      const res = makeRes();
      const next = vi.fn();

      await rateLimiterMiddleware('sensitive')(
        req,
        res as unknown as Response,
        next
      );

      expect(res.headers['RateLimit-Limit']).toBe('5');
      expect(res.headers['RateLimit-Remaining']).toBe('0');
      expect(res.headers['Retry-After']).toBe('900');
      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: ErrorCodes.GENERAL.RATE_LIMIT_EXCEEDED.statusCode,
        })
      );
    });
  });

  describe('error handling', () => {
    it('passes AppError to next', async () => {
      const appError = new AppError({ message: 'app error', statusCode: 401 });
      mockConsumeImpl.mockRejectedValue(appError);

      const req = makeReq();
      const res = makeRes();
      const next = vi.fn();

      await rateLimiterMiddleware('global')(
        req,
        res as unknown as Response,
        next
      );

      expect(next).toHaveBeenCalledWith(appError);
    });

    it('logs and passes unexpected errors', async () => {
      const unexpectedError = new Error('unexpected');
      mockConsumeImpl.mockRejectedValue(unexpectedError);

      const consoleErrorSpy = vi
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);

      const req = makeReq();
      const res = makeRes();
      const next = vi.fn();

      await rateLimiterMiddleware('global')(
        req,
        res as unknown as Response,
        next as NextFunction
      );

      expect(consoleErrorSpy).toHaveBeenCalledWith(
        'Rate limiter unexpected error:',
        unexpectedError
      );
      expect(next).toHaveBeenCalledWith(unexpectedError);

      consoleErrorSpy.mockRestore();
    });
  });
});
