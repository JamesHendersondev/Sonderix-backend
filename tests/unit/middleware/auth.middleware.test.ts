import type { Request, Response } from 'express';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import authMiddleware from '@/shared/middleware/auth.middleware';
import AppError from '@/shared/utils/api-error';
import * as jwtUtils from '@/shared/utils/jwt';
import { findSessionBySessionId } from '@/modules/auth/auth.repository';
import type { AccessTokenPayload } from '@/shared/utils/jwt';
import ErrorCodes from '@/shared/constants/error-codes';

vi.mock('@/modules/auth/auth.repository', () => ({
  findSessionBySessionId: vi.fn(),
}));

type RequestWithUser = Request & {
  user?: {
    role?: unknown;
    userId?: string;
    sessionID?: string;
  };
};

describe('authMiddleware', () => {
  const findSessionBySessionIdMock = vi.mocked(findSessionBySessionId);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should call next() and attach user payload for a valid token', async () => {
    const samplePayload = {
      sid: 'session-123',
      role: 'ADMIN',
      iss: 'issuer',
      aud: 'audience',
      jti: 'token-id',
      iat: Date.now(),
      nbf: Date.now(),
      token_type: 'normal',
    } as AccessTokenPayload;
    const verifySpy = vi
      .spyOn(jwtUtils, 'verifyAccessToken')
      .mockReturnValue(samplePayload);
    findSessionBySessionIdMock.mockResolvedValue({
      id: 'session-123',
      userId: 'user-1',
    } as never);

    const req = {
      get: vi.fn().mockReturnValue('Bearer valid-token'),
      cookies: {},
    } as unknown as RequestWithUser;
    const res = {} as Response;
    const next = vi.fn();

    await authMiddleware(req, res, next);

    expect(verifySpy).toHaveBeenCalledWith('valid-token');
    expect(findSessionBySessionIdMock).toHaveBeenCalledWith('session-123');
    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith();
    expect(req.user).toEqual({
      role: 'ADMIN',
      userId: 'user-1',
      sessionID: 'session-123',
    });
  });

  it('should throw a 401 error if no token is provided', async () => {
    const req = {
      get: vi.fn().mockReturnValue(undefined),
      cookies: {},
    } as unknown as RequestWithUser;
    const res = {} as Response;
    const next = vi.fn();

    const promise = authMiddleware(req, res, next);

    await expect(promise).rejects.toBeInstanceOf(AppError);
    await expect(promise).rejects.toMatchObject({
      statusCode: ErrorCodes.GENERAL.UNAUTHORIZED.statusCode,
    });
    expect(next).not.toHaveBeenCalled();
  });
});
