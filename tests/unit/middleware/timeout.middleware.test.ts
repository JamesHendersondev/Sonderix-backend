import type { Request, Response } from 'express';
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

const originalEnv = {
  REQUEST_TIMEOUT_MS: process.env.REQUEST_TIMEOUT_MS,
};

vi.mock('@/config/env', () => ({
  env: {
    REQUEST_TIMEOUT_MS: Number(process.env.REQUEST_TIMEOUT_MS) || 100,
  },
}));

vi.mock('@/shared/utils/api-error', () => ({
  default: class AppError extends Error {
    public statusCode: number;
    public code?: string;
    public isOperational: boolean;
    public isUnExpectedError: boolean;
    constructor(options: {
      message: string;
      statusCode: number;
      code?: string;
      isOperational?: boolean;
      isUnExpectedError?: boolean;
    }) {
      super(options.message);
      this.statusCode = options.statusCode;
      this.code = options.code;
      this.isOperational = options.isOperational ?? true;
      this.isUnExpectedError = options.isUnExpectedError ?? false;
    }
  },
}));

import timeoutMiddleware from '@/shared/middleware/timeout.middleware';

const makeReq = (partial?: {
  socket?: { destroy: ReturnType<typeof vi.fn> };
}): Request =>
  ({
    socket: {
      destroy: partial?.socket?.destroy ?? vi.fn(),
    },
    ...partial,
  }) as unknown as Request;

const makeRes = () => {
  const eventListeners: Record<string, (...args: unknown[]) => void> = {};

  const res = {
    headersSent: false,
    on: vi.fn((event: string, callback: (...args: unknown[]) => void) => {
      eventListeners[event] = callback;
      return res;
    }),
    _eventListeners: eventListeners,
  };

  return res;
};

describe('timeoutMiddleware - Unit Tests', () => {
  beforeAll(() => {
    process.env.REQUEST_TIMEOUT_MS = '100';
  });

  afterAll(() => {
    Object.assign(process.env, originalEnv);
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should call next() immediately when middleware is executed', () => {
    const req = makeReq();
    const res = makeRes();
    const next = vi.fn();

    const middleware = timeoutMiddleware();
    middleware(req, res as unknown as Response, next);

    expect(next).toHaveBeenCalledOnce();
    expect(next).toHaveBeenCalledWith();
  });
});
