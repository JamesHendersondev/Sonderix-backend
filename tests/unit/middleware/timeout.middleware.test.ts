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

import ErrorCodes from '@/shared/constants/error-codes';
import timeoutMiddleware from '@/shared/middleware/timeout.middleware';
import AppError from '@/shared/utils/api-error';

const makeReq = (partial?: {
  socket?: { destroy: ReturnType<typeof vi.fn> };
}): Request =>
  ({
    socket: {
      destroy: partial?.socket?.destroy ?? vi.fn(),
    },
    ...partial,
  }) as unknown as Request;

type EventName = 'finish' | 'close' | 'error';

const makeRes = () => {
  const eventListeners = new Map<EventName, (...args: unknown[]) => void>();

  const res = {
    headersSent: false,
    on: vi.fn((event: string, callback: (...args: unknown[]) => void) => {
      if (event === 'finish' || event === 'close' || event === 'error') {
        eventListeners.set(event, callback);
      }
      return res;
    }),
    _eventListeners: {
      get finish() {
        return eventListeners.get('finish');
      },
      get close() {
        return eventListeners.get('close');
      },
      get error() {
        return eventListeners.get('error');
      },
    },
  };

  return res;
};

describe('timeoutMiddleware - Unit Tests', () => {
  beforeAll(() => {
    process.env.REQUEST_TIMEOUT_MS = '100';
  });

  afterAll(() => {
    if (originalEnv.REQUEST_TIMEOUT_MS === undefined) {
      delete process.env.REQUEST_TIMEOUT_MS;
    } else {
      process.env.REQUEST_TIMEOUT_MS = originalEnv.REQUEST_TIMEOUT_MS;
    }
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

  it('should trigger timeout error when request exceeds timeout duration', () => {
    const req = makeReq();
    const res = makeRes();
    const next = vi.fn();

    const middleware = timeoutMiddleware();
    middleware(req, res as unknown as Response, next);

    next.mockClear();

    vi.advanceTimersByTime(101);

    expect(next).toHaveBeenCalledOnce();
    const errorArg = next.mock.calls[0][0] as AppError;
    expect(errorArg).toBeInstanceOf(AppError);
    expect(errorArg.statusCode).toBe(504);
    expect(errorArg.code).toBe(ErrorCodes.GENERAL.GATEWAY_TIMEOUT.code);
  });

  it('should destroy socket if headers already sent on timeout', () => {
    const destroyMock = vi.fn();
    const req = makeReq({ socket: { destroy: destroyMock } });
    const res = makeRes();
    res.headersSent = true;
    const next = vi.fn();

    const middleware = timeoutMiddleware();
    middleware(req, res as unknown as Response, next);

    next.mockClear();
    vi.advanceTimersByTime(101);

    expect(destroyMock).toHaveBeenCalledOnce();
    expect(next).not.toHaveBeenCalled();
  });

  it('should clear timeout when response finishes early', () => {
    const req = makeReq();
    const res = makeRes();
    const next = vi.fn();

    const middleware = timeoutMiddleware();
    middleware(req, res as unknown as Response, next);

    next.mockClear();

    res._eventListeners.finish?.();

    vi.advanceTimersByTime(101);

    expect(next).not.toHaveBeenCalled();
  });

  it('should clear timeout when connection closes early', () => {
    const req = makeReq();
    const res = makeRes();
    const next = vi.fn();

    const middleware = timeoutMiddleware();
    middleware(req, res as unknown as Response, next);

    next.mockClear();

    res._eventListeners.close?.();

    vi.advanceTimersByTime(101);

    expect(next).not.toHaveBeenCalled();
  });

  it('should clear timeout when response errors early', () => {
    const req = makeReq();
    const res = makeRes();
    const next = vi.fn();

    const middleware = timeoutMiddleware();
    middleware(req, res as unknown as Response, next);

    next.mockClear();

    res._eventListeners.error?.();

    vi.advanceTimersByTime(101);

    expect(next).not.toHaveBeenCalled();
  });

  it('should register event listeners for finish, close, and error', () => {
    const req = makeReq();
    const res = makeRes();
    const next = vi.fn();

    const middleware = timeoutMiddleware();
    middleware(req, res as unknown as Response, next);

    expect(res.on).toHaveBeenCalledWith('finish', expect.any(Function));
    expect(res.on).toHaveBeenCalledWith('close', expect.any(Function));
    expect(res.on).toHaveBeenCalledWith('error', expect.any(Function));
  });

  it('should not trigger timeout multiple times', () => {
    const req = makeReq();
    const res = makeRes();
    const next = vi.fn();

    const middleware = timeoutMiddleware();
    middleware(req, res as unknown as Response, next);

    next.mockClear();

    vi.advanceTimersByTime(101);
    expect(next).toHaveBeenCalledOnce();

    next.mockClear();

    res._eventListeners.finish?.();
    vi.advanceTimersByTime(100);

    expect(next).not.toHaveBeenCalled();
  });
});
