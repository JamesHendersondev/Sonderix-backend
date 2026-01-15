import type { Request, Response } from 'express';
import type * as TsyringeTypes from 'tsyringe';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ErrorCodes from '@/shared/constants/error-codes';
import authMiddleware from '@/shared/middleware/auth.middleware';
import AppError from '@/shared/utils/api-error';
import type { AccessTokenPayload } from '@/shared/utils/jwt';
import * as jwtUtils from '@/shared/utils/jwt';

const { mockAuthRepoInstance } = vi.hoisted(() => ({
  mockAuthRepoInstance: {
    findSessionBySessionId: vi.fn(),
  },
}));

vi.mock('@/modules/auth/auth.repository', () => ({
  AuthRepository: vi.fn().mockImplementation(() => mockAuthRepoInstance),
}));

vi.mock('@/modules/users/users.repository');
vi.mock('@/shared/services/cache.service');
vi.mock('@/modules/cache/cache-invalidation.repository');

vi.mock('tsyringe', async (importOriginal) => {
  const actual = await importOriginal<typeof TsyringeTypes>();
  return {
    ...actual,
    container: {
      ...actual.container,
      resolve: vi.fn((token: unknown) => {
        if (
          token &&
          typeof token === 'object' &&
          'name' in token &&
          token.name === 'AuthRepository'
        ) {
          return mockAuthRepoInstance;
        }

        return (actual.container.resolve as (t: unknown) => unknown)(token);
      }),
    },
  };
});

type RequestWithUser = Request & {
  user?: {
    role?: unknown;
    userId?: string;
    sessionID?: string;
  };
};

describe('authMiddleware', () => {
  beforeEach(() => {
    vi.clearAllMocks();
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

    vi.spyOn(jwtUtils, 'verifyAccessToken').mockReturnValue(samplePayload);

    mockAuthRepoInstance.findSessionBySessionId.mockResolvedValue({
      id: 'session-123',
      userId: 'user-1',
      user: { id: 'user-1', role: 'ADMIN' },
    });

    const req = {
      get: vi.fn().mockReturnValue('Bearer valid-token'),
      cookies: {},
    } as unknown as RequestWithUser;
    const res = {} as Response;
    const next = vi.fn();

    await authMiddleware(req, res, next);

    expect(mockAuthRepoInstance.findSessionBySessionId).toHaveBeenCalledWith(
      'session-123'
    );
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
  });
});
