import type {
  Authenticator,
  Prisma,
  Role,
  Session,
  Subscription,
  User as PrismaUser,
  VerificationToken,
} from '@prisma/client';
import type { Job } from 'bullmq';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ErrorCodes from '@/shared/constants/error-codes';

process.env.SKIP_DB_CLEANUP = 'true';

type FullUser = {
  subscription: Subscription | null;
  authenticator: Authenticator | null;
  sessions: Session[];
  verificationToken: VerificationToken[];
} & PrismaUser;

// -----------------------------------------------------------------------------
// Mocks
// -----------------------------------------------------------------------------

vi.mock('@/modules/users/users.repository', () => ({
  userRepository: {
    findFullUser: vi.fn(),
    createUserWithVerificationToken: vi.fn(),
  },
}));

vi.mock('@/modules/auth/auth.repository', () => ({
  authRepository: {
    findSessionBySessionId: vi.fn(),
    deleteSession: vi.fn(),
    createSession: vi.fn(),
    findSessionByToken: vi.fn(),
    updateSession: vi.fn(),
  },
}));

vi.mock('@/modules/tfa/tfa.repository', () => ({
  tfaRepository: {
    isTwoFactorEnabled: vi.fn(),
    createTotpAuthenticator: vi.fn(),
    findAuthenticatorByUserId: vi.fn(),
    activateAuthenticator: vi.fn(),
  },
}));

vi.mock('@/shared/utils/password', () => ({
  hashPassword: vi.fn(),
  comparePassword: vi.fn(),
}));

vi.mock('@/shared/utils/verification-token', () => ({
  generateToken: vi.fn(),
  hashToken: vi.fn(),
}));

vi.mock('@/shared/utils/crypto', () => ({
  decrypt: vi.fn(),
  generateRefreshToken: vi.fn(),
  hmacHash: vi.fn(),
}));

vi.mock('@/modules/tfa/tfa.util', () => ({
  verifyTotpToken: vi.fn(),
}));

vi.mock('@/shared/utils/jwt', () => ({
  verifyAccessToken: vi.fn(),
  signAccessToken: vi.fn(),
}));

type QueueAddMock = (
  name: string,
  data: unknown,
  opts?: unknown
) => Promise<Job<unknown, unknown>>;

vi.mock('@/lib/queue', () => ({
  __esModule: true,
  default: {
    add: vi.fn<QueueAddMock>(),
  },
}));

// -----------------------------------------------------------------------------
// Imports (must come after mocks for hoisting in some environments,
// though Vitest handles hoisting automatically)
// -----------------------------------------------------------------------------

import emailQueue from '@/lib/queue';
import { authRepository } from '@/modules/auth/auth.repository';
import { authService } from '@/modules/auth/auth.service';
import { tfaRepository } from '@/modules/tfa/tfa.repository';
import * as tfaUtil from '@/modules/tfa/tfa.util';
import type { SanitizedUserType } from '@/modules/types/response.type';
import { userRepository } from '@/modules/users/users.repository';
import * as cryptoUtils from '@/shared/utils/crypto';
import type { AccessTokenPayload } from '@/shared/utils/jwt';
import * as jwtUtils from '@/shared/utils/jwt';
import * as passwordUtils from '@/shared/utils/password';
import * as tokenUtils from '@/shared/utils/verification-token';

const mockedUserRepository = vi.mocked(userRepository);
const mockedPasswordUtils = vi.mocked(passwordUtils);
const mockedTokenUtils = vi.mocked(tokenUtils);
const mockedEmailQueue = vi.mocked(emailQueue);
const mockedAuthRepository = vi.mocked(authRepository);
const mockedTfaRepository = vi.mocked(tfaRepository);
const mockedCryptoUtils = vi.mocked(cryptoUtils);
const mockedTfaUtil = vi.mocked(tfaUtil);
const mockedJwtUtils = vi.mocked(jwtUtils);

const queueJobMock = {
  id: 'job-id',
  name: 'send-verification-email',
} as unknown as Job<unknown, unknown>;

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

const buildUser = (overrides: Partial<PrismaUser> = {}): PrismaUser => {
  const now = new Date();

  const base: PrismaUser = {
    id: 'user-id',
    email: 'user@example.com',
    name: 'Test User',
    avatarUrl: null,
    hashedPassword: 'hashed-password',
    emailVerified: null,
    role: 'MEMBER' as Role,
    createdAt: now,
    updatedAt: now,
    stripeCustomerId: null,
    unconfirmedEmail: null,
  };

  return { ...base, ...overrides };
};

const buildSession = (overrides: Partial<Session> = {}): Session => {
  const now = new Date();
  const base: Session = {
    id: 'session-id',
    userId: 'user-id',
    tokenHash: 'token-hash',
    previousTokenHash: null,
    previousTokenConsumed: false,
    previousTokenGraceUntil: null,
    rotationCounter: 0,
    issued_at: now,
    expires: new Date(now.getTime() + 60_000),
    last_used_at: now,
    ipAddress: null,
    userAgent: null,
    createdAt: now,
    updatedAt: now,
  };

  return { ...base, ...overrides };
};

type SessionWithUser = Prisma.SessionGetPayload<{ include: { user: true } }>;

const buildSessionWithUser = (
  overrides: Partial<SessionWithUser> = {}
): SessionWithUser => {
  const { user: userOverrides, ...sessionOverrides } = overrides;
  return {
    ...buildSession(sessionOverrides as Partial<Session>),
    user: userOverrides ? { ...buildUser(), ...userOverrides } : buildUser(),
  };
};

// -----------------------------------------------------------------------------
// Tests
// -----------------------------------------------------------------------------

describe('auth.service registerUser', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('registers a new user when email is not taken', async () => {
    const input = {
      name: 'Jane Doe',
      email: 'jane@example.com',
      password: 'Str0ngPassword!',
    };

    const sanitizedUser: SanitizedUserType = {
      id: 'user-id',
      name: input.name ?? null,
      email: input.email,
      role: 'MEMBER',
      emailVerified: null,
      avatarUrl: null,
    };

    mockedUserRepository.findFullUser.mockResolvedValue(null);
    mockedPasswordUtils.hashPassword.mockResolvedValue('hashed-password');
    mockedUserRepository.createUserWithVerificationToken.mockResolvedValue(
      sanitizedUser
    );
    mockedTokenUtils.generateToken.mockReturnValue('token');
    mockedTokenUtils.hashToken.mockReturnValue('hashed-token');
    mockedEmailQueue.add.mockResolvedValue(queueJobMock);

    const result = await authService.registerUser(input, '123');

    expect(result).toEqual(sanitizedUser);
    expect(mockedUserRepository.findFullUser).toHaveBeenCalledWith({
      email: input.email,
    });
    expect(mockedPasswordUtils.hashPassword).toHaveBeenCalledWith(
      input.password
    );
    expect(
      mockedUserRepository.createUserWithVerificationToken
    ).toHaveBeenCalledWith({
      name: input.name,
      email: input.email,
      hashedPassword: 'hashed-password',
      verificationToken: {
        hashedToken: 'hashed-token',
        purpose: 'EMAIL_VERIFICATION',
        expires: expect.any(Date) as Date,
      },
    });
    expect(mockedEmailQueue.add).toHaveBeenCalledWith(
      'send-verification-email',
      expect.objectContaining({
        email: input.email,
        name: sanitizedUser.name,
        token: 'token',
      })
    );
  });

  it('throws when the email already exists', async () => {
    const input = {
      name: 'Jane Doe',
      email: 'jane@example.com',
      password: 'Str0ngPassword!',
    };

    const now = new Date();

    const existingUser: FullUser = {
      id: 'existing-id',
      name: 'Existing User',
      email: input.email,
      hashedPassword: 'existing-hash',
      emailVerified: null,
      role: 'MEMBER',
      createdAt: now,
      updatedAt: now,
      stripeCustomerId: null,
      avatarUrl: null,
      unconfirmedEmail: null,
      subscription: null,
      authenticator: null,
      sessions: [],
      verificationToken: [],
    };

    mockedUserRepository.findFullUser.mockResolvedValue(existingUser);

    await expect(authService.registerUser(input, '123')).rejects.toMatchObject({
      statusCode: ErrorCodes.USER.USER_ALREADY_EXISTS.statusCode,
      code: ErrorCodes.USER.USER_ALREADY_EXISTS.code,
    });

    expect(
      mockedUserRepository.createUserWithVerificationToken
    ).not.toHaveBeenCalled();
  });
});

describe('auth.service loginUser', () => {
  const verifiedUser: FullUser = {
    ...buildUser({
      emailVerified: new Date(),
      hashedPassword: 'hashed-password',
    }),
    subscription: null,
    authenticator: null,
    sessions: [],
    verificationToken: [],
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns access and refresh tokens when authenticator is inactive', async () => {
    mockedUserRepository.findFullUser.mockResolvedValue(verifiedUser);
    mockedPasswordUtils.comparePassword.mockResolvedValue(true);
    mockedTfaRepository.findAuthenticatorByUserId.mockResolvedValue({
      id: 'auth-1',
      userId: verifiedUser.id,
      encryptedTotpSecret: 'encrypted-secret',
      active: false,
      hashedRecoveryCodes: [],
      hashedEmailCode: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    mockedCryptoUtils.generateRefreshToken.mockReturnValue('refresh-token');
    mockedCryptoUtils.hmacHash.mockReturnValue('refresh-hash');

    const createdSession = buildSession({
      id: 'session-1',
      userId: verifiedUser.id,
      tokenHash: 'refresh-hash',
      expires: new Date(Date.now() + 120_000),
    });
    mockedAuthRepository.createSession.mockResolvedValue(createdSession);
    mockedJwtUtils.signAccessToken.mockReturnValue('access-token');

    const result = await authService.loginUser(
      verifiedUser.email,
      'PlainPassword123!'
    );

    expect(result).toEqual({
      tfaRequired: false,
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      refreshExpires: createdSession.expires,
    });
    expect(mockedTfaRepository.findAuthenticatorByUserId).toHaveBeenCalledWith(
      verifiedUser.id
    );
    expect(mockedJwtUtils.signAccessToken).toHaveBeenCalledWith(
      createdSession.id,
      verifiedUser.role
    );
  });

  it('prompts for 2FA only when authenticator is active', async () => {
    mockedUserRepository.findFullUser.mockResolvedValue(verifiedUser);
    mockedPasswordUtils.comparePassword.mockResolvedValue(true);
    mockedTfaRepository.findAuthenticatorByUserId.mockResolvedValue({
      id: 'auth-2',
      userId: verifiedUser.id,
      encryptedTotpSecret: 'encrypted-secret',
      active: true,
      hashedRecoveryCodes: ['code'],
      hashedEmailCode: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    mockedCryptoUtils.generateRefreshToken.mockReturnValue('refresh-token');
    mockedCryptoUtils.hmacHash.mockReturnValue('refresh-hash');

    const createdSession = buildSession({
      id: 'session-2',
      userId: verifiedUser.id,
      tokenHash: 'refresh-hash',
      expires: new Date(Date.now() + 120_000),
    });
    mockedAuthRepository.createSession.mockResolvedValue(createdSession);
    mockedJwtUtils.signAccessToken.mockReturnValue('challenge-token');

    const result = await authService.loginUser(
      verifiedUser.email,
      'PlainPassword123!'
    );

    expect(result).toEqual({
      tfaRequired: true,
      challengeToken: 'challenge-token',
    });
    expect(mockedJwtUtils.signAccessToken).toHaveBeenCalledWith(
      createdSession.id,
      verifiedUser.role,
      'temporary'
    );
    expect(mockedCryptoUtils.generateRefreshToken).toHaveBeenCalled();
  });
});

describe('auth.service verifyTfaLogin', () => {
  const basePayload: AccessTokenPayload = {
    iss: 'issuer',
    aud: 'audience',
    sid: 'session-123',
    role: 'MEMBER',
    jti: 'token-id',
    iat: Math.floor(Date.now() / 1000),
    nbf: Math.floor(Date.now() / 1000),
    token_type: 'temporary',
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('completes the 2FA challenge and returns fresh tokens', async () => {
    mockedJwtUtils.verifyAccessToken.mockReturnValue(basePayload);
    const oldSession = buildSessionWithUser({
      id: 'session-123',
      userId: 'user-001',
      expires: new Date(Date.now() + 60_000),
      tokenHash: 'old-hash',
      previousTokenHash: null,
      previousTokenConsumed: false,
      previousTokenGraceUntil: null,
      rotationCounter: 1,
      user: buildUser({ id: 'user-001', role: 'MEMBER' as Role }),
    });

    mockedAuthRepository.findSessionBySessionId.mockResolvedValue(oldSession);
    mockedTfaRepository.findAuthenticatorByUserId.mockResolvedValue({
      id: 'auth-1',
      userId: 'user-001',
      encryptedTotpSecret: 'encrypted-secret',
      active: true,
      hashedRecoveryCodes: [],
      hashedEmailCode: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    mockedCryptoUtils.decrypt.mockReturnValue('plain-secret');
    mockedTfaUtil.verifyTotpToken.mockReturnValue(true);
    mockedAuthRepository.deleteSession.mockResolvedValue();
    mockedCryptoUtils.generateRefreshToken.mockReturnValue('new-refresh-token');
    mockedCryptoUtils.hmacHash.mockReturnValue('new-refresh-hash');

    const newSession = buildSession({
      id: 'session-456',
      userId: 'user-001',
      tokenHash: 'new-refresh-hash',
      expires: new Date(Date.now() + 120_000),
      previousTokenHash: null,
      previousTokenConsumed: false,
      previousTokenGraceUntil: null,
      rotationCounter: 2,
    });
    mockedAuthRepository.createSession.mockResolvedValue(newSession);
    mockedJwtUtils.signAccessToken.mockReturnValue('access-token');

    const result = await authService.verifyTfaLogin(
      'challenge-token',
      '123456'
    );

    expect(result).toEqual({
      accessToken: 'access-token',
      refreshToken: 'new-refresh-token',
      refreshExpires: newSession.expires,
    });
    expect(mockedAuthRepository.deleteSession).toHaveBeenCalledWith(
      oldSession.id
    );
    expect(mockedAuthRepository.createSession).toHaveBeenCalledWith(
      oldSession.userId,
      'new-refresh-hash'
    );
    expect(mockedJwtUtils.signAccessToken).toHaveBeenCalledWith(
      newSession.id,
      oldSession.user.role
    );
  });
});

describe('auth.service sessionRefresh', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rotates refresh token and updates session metadata', async () => {
    const oldSession = buildSessionWithUser({
      id: 'session-old',
      userId: 'user-1',
      expires: new Date(Date.now() + 60_000),
      tokenHash: 'stored-token-hash',
      previousTokenHash: null,
      previousTokenConsumed: false,
      previousTokenGraceUntil: null,
      rotationCounter: 2,
      user: buildUser({ id: 'user-1', role: 'MEMBER' as Role }),
    });

    mockedCryptoUtils.hmacHash.mockReturnValueOnce('stored-token-hash');
    mockedAuthRepository.findSessionByToken.mockResolvedValue(oldSession);
    mockedCryptoUtils.generateRefreshToken.mockReturnValue('new-refresh');
    mockedCryptoUtils.hmacHash.mockReturnValueOnce('new-refresh-hash');

    const freshSession = buildSession({
      id: 'session-new',
      userId: 'user-1',
      tokenHash: 'new-refresh-hash',
      previousTokenHash: null,
      previousTokenConsumed: false,
      previousTokenGraceUntil: null,
      rotationCounter: 0,
      expires: new Date(Date.now() + 120_000),
    });
    mockedAuthRepository.createSession.mockResolvedValue(freshSession);

    const updatedSession = buildSessionWithUser({
      id: freshSession.id,
      userId: freshSession.userId,
      tokenHash: freshSession.tokenHash,
      previousTokenHash: 'stored-token-hash',
      previousTokenConsumed: false,
      previousTokenGraceUntil: freshSession.previousTokenGraceUntil,
      rotationCounter: oldSession.rotationCounter + 1,
      expires: freshSession.expires,
      issued_at: freshSession.issued_at,
      last_used_at: freshSession.last_used_at,
      createdAt: freshSession.createdAt,
      updatedAt: freshSession.updatedAt,
      ipAddress: freshSession.ipAddress,
      userAgent: freshSession.userAgent,
      user: buildUser({ id: oldSession.user.id, role: oldSession.user.role }),
    });
    mockedAuthRepository.updateSession.mockResolvedValue(updatedSession);
    mockedJwtUtils.signAccessToken.mockReturnValue('new-access');

    const result = await authService.sessionRefresh('incoming-refresh');

    expect(result).toEqual({
      accessToken: 'new-access',
      refreshToken: 'new-refresh',
      refreshExpires: updatedSession.expires,
    });
    expect(mockedAuthRepository.updateSession).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId: freshSession.id,
        tokenHash: 'new-refresh-hash',
        previousTokenHash: 'stored-token-hash',
        previousTokenConsumed: false,
      })
    );
    expect(mockedJwtUtils.signAccessToken).toHaveBeenCalledWith(
      freshSession.id,
      oldSession.user.role
    );
  });

  it('throws an error for a reused token within the grace period due to a logic bug', async () => {
    const oldSession = buildSessionWithUser({
      id: 'session-old',
      userId: 'user-1',
      expires: new Date(Date.now() + 60_000),
      tokenHash: 'current-hash',
      previousTokenHash: 'previous-hash',
      previousTokenConsumed: false,
      previousTokenGraceUntil: new Date(Date.now() + 10_000),
      rotationCounter: 5,
      user: buildUser({ id: 'user-1', role: 'MEMBER' as Role }),
    });

    mockedCryptoUtils.hmacHash.mockReturnValueOnce('previous-hash');
    mockedAuthRepository.findSessionByToken.mockResolvedValue(oldSession);

    mockedCryptoUtils.generateRefreshToken.mockReturnValue('new-refresh-token');
    mockedCryptoUtils.hmacHash.mockReturnValueOnce('new-refresh-hash');

    const createdSession = buildSession({
      id: 'session-new',
      userId: 'user-1',
      tokenHash: 'different-from-new-hash',
      previousTokenHash: 'new-refresh-hash',
      previousTokenGraceUntil: oldSession.previousTokenGraceUntil,
    });
    mockedAuthRepository.createSession.mockResolvedValue(createdSession);

    await expect(
      authService.sessionRefresh('previous-refresh-token')
    ).rejects.toMatchObject({
      statusCode: ErrorCodes.AUTH.REFRESH_TOKEN_NOT_FOUND.statusCode,
      code: ErrorCodes.AUTH.REFRESH_TOKEN_NOT_FOUND.code,
    });

    expect(mockedAuthRepository.deleteSession).toHaveBeenCalledWith(
      oldSession.id
    );
  });
});
