import { describe, it, expect, vi, beforeEach } from 'vitest';
import { registerUser, loginUser } from '@/modules/auth/auth.service';
import AppError from '@/shared/utils/api-error';
import ErrorCodes from '@/shared/constants/error-codes';
import emailQueue from '@/lib/queue';
import * as userRepository from '@/modules/users/users.repository';
import * as passwordUtils from '@/shared/utils/password';
import * as tokenUtils from '@/shared/utils/verification-token';
import * as authRepository from '@/modules/auth/auth.repository';
import * as jwtUtils from '@/shared/utils/jwt';
import * as tfaModel from '@/modules/tfa/tfa.repository';
import * as cryptoModel from '@/shared/utils/crypto';
import type {
  RegisterUserData,
  SanitizedUser,
} from '@/modules/auth/auth.types';
import type { User, Session } from '@prisma/client';

vi.mock('@/lib/queue', () => ({
  default: { add: vi.fn() },
}));

vi.mock('@/modules/users/users.repository', () => ({
  findByEmail: vi.fn(),
  createUser: vi.fn(),
  createVerificationToken: vi.fn(),
}));

vi.mock('@/shared/utils/password', () => ({
  hashPassword: vi.fn(),
  comparePassword: vi.fn(),
}));

vi.mock('@/shared/utils/verification-token', () => ({
  generateToken: vi.fn(),
  hashToken: vi.fn(),
}));

vi.mock('@/modules/auth/auth.repository', () => ({
  createSession: vi.fn(),
}));

vi.mock('@/shared/utils/jwt', () => ({
  signAccessToken: vi.fn(),
}));

vi.mock('@/modules/tfa/tfa.repository', () => ({
  findAuthenticatorByUserId: vi.fn(),
}));

vi.mock('@/shared/utils/crypto', () => ({
  generateRefreshToken: vi.fn(),
  hmacHash: vi.fn(),
}));

const emailQueueAddMock = vi.mocked(emailQueue.add);
const findByEmailMock = vi.mocked(userRepository.findByEmail);
const createUserMock = vi.mocked(userRepository.createUser);
const createVerificationTokenMock = vi.mocked(
  userRepository.createVerificationToken
);
const hashPasswordMock = vi.mocked(passwordUtils.hashPassword);
const comparePasswordMock = vi.mocked(passwordUtils.comparePassword);
const generateTokenMock = vi.mocked(tokenUtils.generateToken);
const hashTokenMock = vi.mocked(tokenUtils.hashToken);
const createSessionMock = vi.mocked(authRepository.createSession);
const signAccessTokenMock = vi.mocked(jwtUtils.signAccessToken);
const findAuthenticatorByUserIdMock = vi.mocked(
  tfaModel.findAuthenticatorByUserId
);
const generateRefreshTokenMock = vi.mocked(cryptoModel.generateRefreshToken);
const hmacHashMock = vi.mocked(cryptoModel.hmacHash);

describe('Auth Service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('registerUser', () => {
    const registerPayload: RegisterUserData = {
      email: 'new.user@example.com',
      password: 'StrongP@ssw0rd!',
      name: 'New User',
    };

    const createdUser: User = {
      id: 'user-123',
      email: registerPayload.email,
      name: registerPayload.name ?? null,
      hashedPassword: 'hashed-password',
      emailVerified: null,
      role: 'MEMBER',
      createdAt: new Date('2024-01-01T00:00:00Z'),
      updatedAt: new Date('2024-01-01T00:00:00Z'),
      stripeCustomerId: null,
    };

    const sanitizedUser: SanitizedUser = {
      name: createdUser.name,
      email: createdUser.email,
      role: createdUser.role,
    };

    it('should create a new user and enqueue verification email', async () => {
      findByEmailMock.mockResolvedValue(null);
      hashPasswordMock.mockResolvedValue('hashed-password');
      createUserMock.mockResolvedValue(createdUser);
      generateTokenMock.mockReturnValue('verification-token');
      hashTokenMock.mockReturnValue('hashed-token');
      createVerificationTokenMock.mockResolvedValue(undefined);
      emailQueueAddMock.mockResolvedValue(undefined as never);

      const result = await registerUser(registerPayload);

      expect(findByEmailMock).toHaveBeenCalledWith(registerPayload.email);
      expect(hashPasswordMock).toHaveBeenCalledWith(registerPayload.password);
      expect(createUserMock).toHaveBeenCalledWith({
        name: registerPayload.name,
        email: registerPayload.email,
        hashedPassword: 'hashed-password',
      });
      expect(generateTokenMock).toHaveBeenCalled();
      expect(hashTokenMock).toHaveBeenCalledWith('verification-token');
      expect(createVerificationTokenMock).toHaveBeenCalledWith({
        email: registerPayload.email,
        token: 'hashed-token',
        purpose: 'EMAIL_VERIFICATION',
      });
      expect(emailQueueAddMock).toHaveBeenCalledWith(
        'send-verification-email',
        {
          email: createdUser.email,
          name: createdUser.name,
          token: 'verification-token',
        }
      );
      expect(result).toEqual(sanitizedUser);
    });

    it('should throw AppError when user already exists', async () => {
      findByEmailMock.mockResolvedValue({
        id: 'existing-user',
      } as unknown as User);

      const promise = registerUser(registerPayload);

      await expect(promise).rejects.toBeInstanceOf(AppError);
      await expect(promise).rejects.toMatchObject({
        statusCode: ErrorCodes.USER.USER_ALREADY_EXISTS.statusCode,
      });
      expect(createUserMock).not.toHaveBeenCalled();
      expect(hashPasswordMock).not.toHaveBeenCalled();
      expect(emailQueueAddMock).not.toHaveBeenCalled();
    });

    it('should propagate error when createUser fails', async () => {
      findByEmailMock.mockResolvedValue(null);
      hashPasswordMock.mockResolvedValue('hashed-password');
      const dbError = new Error('Database failure');
      createUserMock.mockRejectedValue(dbError);

      const promise = registerUser(registerPayload);

      await expect(promise).rejects.toBe(dbError);
      expect(createVerificationTokenMock).not.toHaveBeenCalled();
      expect(emailQueueAddMock).not.toHaveBeenCalled();
    });
  });

  describe('loginUser', () => {
    const verifiedUser = {
      id: 'user-001',
      email: 'verified@example.com',
      name: 'Verified User',
      hashedPassword: 'hashed-password',
      emailVerified: new Date('2024-01-01T00:00:00Z'),
      role: 'MEMBER',
    } as unknown as User;

    const session: Session = {
      id: 'session-123',
      userId: verifiedUser.id,
      token_hash: 'stored-hash',
      prev_token_hash: null,
      prev_token_consumed: false,
      prev_token_grace_until: null,
      expires: new Date('2025-01-01T00:00:00Z'),
      createdAt: new Date('2024-01-01T00:00:00Z'),
      updatedAt: new Date('2024-01-01T00:00:00Z'),
      rotation_counter: 0,
      issued_at: new Date('2024-01-01T00:00:00Z'),
      last_used_at: new Date('2024-01-02T00:00:00Z'),
      ipAddress: '127.0.0.1',
      userAgent: 'vitest-suite',
    };

    it('should issue tokens when credentials are valid', async () => {
      const callOrder: string[] = [];

      findByEmailMock.mockImplementation(async (email) => {
        callOrder.push('findByEmail');
        expect(email).toBe(verifiedUser.email);
        return verifiedUser;
      });
      comparePasswordMock.mockImplementation(async (plain, hashed) => {
        callOrder.push('comparePassword');
        expect(plain).toBe('sup3r-secret');
        expect(hashed).toBe(verifiedUser.hashedPassword);
        return true;
      });
      findAuthenticatorByUserIdMock.mockImplementation(async (userId) => {
        callOrder.push('findAuthenticator');
        expect(userId).toBe(verifiedUser.id);
        return null;
      });
      generateRefreshTokenMock.mockImplementation(() => {
        callOrder.push('generateRefreshToken');
        return 'plain-refresh-token';
      });
      hmacHashMock.mockImplementation((token) => {
        callOrder.push('hmacHash');
        expect(token).toBe('plain-refresh-token');
        return 'hashed-refresh-token';
      });
      createSessionMock.mockImplementation(async (userId, tokenHash) => {
        callOrder.push('createSession');
        expect(userId).toBe(verifiedUser.id);
        expect(tokenHash).toBe('hashed-refresh-token');
        return session;
      });
      signAccessTokenMock.mockImplementation((sessionId, role) => {
        callOrder.push('signAccessToken');
        expect(sessionId).toBe(session.id);
        expect(role).toBe(verifiedUser.role);
        return 'access-token';
      });

      const result = await loginUser(verifiedUser.email, 'sup3r-secret');

      expect(result).toEqual({
        accessToken: 'access-token',
        refreshToken: 'plain-refresh-token',
        refreshExpires: session.expires,
        tfaRequired: false,
      });
      expect(callOrder).toEqual([
        'findByEmail',
        'comparePassword',
        'findAuthenticator',
        'generateRefreshToken',
        'hmacHash',
        'createSession',
        'signAccessToken',
      ]);
    });

    it('should throw 404 when user is not found', async () => {
      findByEmailMock.mockResolvedValue(null);

      const promise = loginUser('missing@example.com', 'irrelevant');

      await expect(promise).rejects.toBeInstanceOf(AppError);
      await expect(promise).rejects.toMatchObject({
        statusCode: ErrorCodes.USER.USER_NOT_FOUND.statusCode,
      });
      expect(comparePasswordMock).not.toHaveBeenCalled();
      expect(createSessionMock).not.toHaveBeenCalled();
    });

    it('should throw 401 when password is incorrect', async () => {
      findByEmailMock.mockResolvedValue(verifiedUser);
      comparePasswordMock.mockResolvedValue(false);

      const promise = loginUser(verifiedUser.email, 'bad-password');

      await expect(promise).rejects.toBeInstanceOf(AppError);
      await expect(promise).rejects.toMatchObject({
        statusCode: ErrorCodes.AUTH.INVALID_PASSWORD.statusCode,
      });
      expect(findAuthenticatorByUserIdMock).not.toHaveBeenCalled();
      expect(createSessionMock).not.toHaveBeenCalled();
    });
  });
});
