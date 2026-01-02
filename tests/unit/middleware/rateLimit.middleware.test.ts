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
      GLOBAL_POINT: 1000,
      AUTH_POINT: 10,
      IDENTITY_POINT: 50,
      SENSITIVE_POINT: 5,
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
  user?: {
    userId: string;
  };
}

const makeReq = (partial?: MockRequest): Request => {
  return {
    ip: partial?.ip ?? '1.2.3.4',
    socket: { remoteAddress: partial?.socket?.remoteAddress ?? undefined },
    user: partial?.user,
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
    process.env.GLOBAL_POINT = '1000';
    process.env.AUTH_POINT = '10';
    process.env.IDENTITY_POINT = '50';
    process.env.SENSITIVE_POINT = '5';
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
    if (originalIdentityPoint !== undefined) {
      process.env.IDENTITY_POINT = originalIdentityPoint;
    } else {
      delete process.env.IDENTITY_POINT;
    }
    if (originalSensitivePoint !== undefined) {
      process.env.SENSITIVE_POINT = originalSensitivePoint;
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

  afterEach(() => {
    mockConsumeImpl.mockClear();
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
      const customMessage = 'Custom rate limit message';

      await rateLimiterMiddleware('global', customMessage)(
        req,
        res as unknown as Response,
        next
      );

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          message: customMessage,
        })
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
      const customMessage = 'Too many auth attempts';

      await rateLimiterMiddleware('auth', customMessage)(
        req,
        res as unknown as Response,
        next
      );

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          message: customMessage,
        })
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
      const appError = new AppError({
        message: 'app error',
        statusCode: 401,
      });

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

      const req = makeReq();
      const res = makeRes();
      const next = vi.fn();

      const consoleErrorSpy = vi
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);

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
