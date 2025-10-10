import type { Request, Response } from 'express';
import { describe, it, expect, vi } from 'vitest';
import authorize from '@/shared/middleware/authorize.middleware';
import AppError from '@/shared/utils/api-error';
import ErrorCodes from '@/shared/constants/error-codes';

type RequestWithUser = Request & {
  user?: {
    role?: unknown;
    userId?: string;
    sessionID?: string;
  };
};

describe('authorizationMiddleware', () => {
  it('should call next() if user has the required role', async () => {
    const middleware = authorize(['ADMIN']);
    const req = {
      user: { userId: '1', role: 'ADMIN' },
    } as unknown as RequestWithUser;
    const res = {} as Response;
    const next = vi.fn();

    await middleware(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith();
  });

  it('should throw a 403 error if user does not have the required role', async () => {
    const middleware = authorize(['ADMIN']);
    const req = {
      user: { userId: '1', role: 'MEMBER' },
    } as unknown as RequestWithUser;
    const res = {} as Response;
    const next = vi.fn();

    const promise = middleware(req, res, next);

    await expect(promise).rejects.toBeInstanceOf(AppError);
    await expect(promise).rejects.toMatchObject({
      statusCode: ErrorCodes.GENERAL.FORBIDDEN.statusCode,
    });
    expect(next).not.toHaveBeenCalled();
  });
});
