import type { Request, Response } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthRepository } from '@/modules/auth/auth.repository';
import { CacheInvalidationRepository } from '@/modules/cache/cache-invalidation.repository';
import { UserRepository } from '@/modules/users/users.repository';
import ErrorCodes from '@/shared/constants/error-codes';
import authMiddleware from '@/shared/middleware/auth.middleware';
import { CacheService } from '@/shared/services/cache.service';
import AppError from '@/shared/utils/api-error';
import type { AccessTokenPayload } from '@/shared/utils/jwt';
import * as jwtUtils from '@/shared/utils/jwt';

vi.mock('@/modules/users/users.repository');
vi.mock('@/shared/services/cache.service');
vi.mock('@/modules/cache/cache-invalidation.repository');

vi.mock('@/modules/auth/auth.repository', () => ({
  AuthRepository: vi.fn().mockImplementation(() => ({
    findSessionBySessionId: vi.fn(),
  })),
}));

vi.mock('tsyringe', () => ({
  container: {
    resolve: vi.fn(<T>(token: new (...args: any[]) => T) => new token()),
  },
}));

type RequestWithUser = Request & {
  user?: {
    role?: unknown;
    userId?: string;
    sessionID?: string;
  };
};

describe('authMiddleware', () => {
  const mockUserRepo = new UserRepository(
    {} as unknown as CacheService,
    {} as unknown as CacheInvalidationRepository
  );
  const mockCacheService = new CacheService();
  const mockInvalidationRepo = new CacheInvalidationRepository();

  const authRepositoryMock = new AuthRepository(
    mockUserRepo,
    mockCacheService,
    mockInvalidationRepo
  );

  const findSessionByIdMock = authRepositoryMock.findSessionBySessionId;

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

    const verifySpy = vi
      .spyOn(jwtUtils, 'verifyAccessToken')
      .mockReturnValue(samplePayload);

    vi.mocked(findSessionByIdMock).mockResolvedValue({
      id: 'session-123',
      userId: 'user-1',
      tokenHash: 'hash',
      previousTokenHash: null,
      previousTokenConsumed: false,
      previousTokenGraceUntil: null,
      rotationCounter: 0,
      issuedAt: new Date(),
      lastUsedAt: new Date(),
      expires: new Date(),
      ipAddress: '127.0.0.1',
      userAgent: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      ipCountry: 'US',
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
      user: {
        id: 'user-1',
        email: 'test@example.com',
      } as any,
    });

    const req = {
      get: vi.fn().mockReturnValue('Bearer valid-token'),
      cookies: {},
    } as unknown as RequestWithUser;
    const res = {} as Response;
    const next = vi.fn();

    await authMiddleware(req, res, next);

    expect(verifySpy).toHaveBeenCalledWith('valid-token');
    expect(findSessionByIdMock).toHaveBeenCalledWith('session-123');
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
