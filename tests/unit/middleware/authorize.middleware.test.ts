import type { Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';

import ErrorCodes from '@/shared/constants/error-codes';
import authorize from '@/shared/middleware/authorize.middleware';
import AppError from '@/shared/utils/api-error';

type RequestWithUser = Request & {
  user?: {
    role?: unknown;
    userId?: string;
    sessionID?: string;
  };
};

describe('authorizationMiddleware', () => {
  it('should call next() if user has the required role', () => {
    const middleware = authorize(['ADMIN']);
    const req = {
      user: { userId: '1', role: 'ADMIN' },
    } as unknown as RequestWithUser;
    const res = {} as Response;
    const next = vi.fn();

    middleware(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith();
  });

  it('should throw a 403 error if user does not have the required role', () => {
    expect.assertions(3);

    const middleware = authorize(['ADMIN']);
    const req = {
      user: { userId: '1', role: 'MEMBER' },
    } as unknown as RequestWithUser;
    const res = {} as Response;
    const next = vi.fn();

    try {
      middleware(req, res, next);
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect(error).toMatchObject({
        statusCode: ErrorCodes.GENERAL.FORBIDDEN.statusCode,
      });
    }

    expect(next).not.toHaveBeenCalled();
  });
});
