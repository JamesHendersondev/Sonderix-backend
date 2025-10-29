import type { Prisma, User as PrismaUser, Role, Session } from '@prisma/client';
import type { Job } from 'bullmq';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ErrorCodes from '../../src/shared/constants/error-codes';

process.env.SKIP_DB_CLEANUP = 'true';

vi.mock('../../src/modules/users/users.repository', () => ({
  findByEmail: vi.fn(),
  createUserWithVerificationToken: vi.fn(),
}));

vi.mock('../../src/modules/auth/auth.repository', () => ({
  findSessionBySessionId: vi.fn(),
  deleteSession: vi.fn(),
  createSession: vi.fn(),
  findSessionByToken: vi.fn(),
  updateSession: vi.fn(),
}));

vi.mock('../../src/modules/tfa/tfa.repository', () => ({
  findAuthenticatorByUserId: vi.fn(),
}));

vi.mock('../../src/shared/utils/password', () => ({
  hashPassword: vi.fn(),
  comparePassword: vi.fn(),
}));

vi.mock('../../src/shared/utils/verification-token', () => ({
  generateToken: vi.fn(),
  hashToken: vi.fn(),
}));

vi.mock('../../src/shared/utils/crypto', () => ({
  decrypt: vi.fn(),
  generateRefreshToken: vi.fn(),
  hmacHash: vi.fn(),
}));

vi.mock('../../src/modules/tfa/tfa.util', () => ({
  verifyTotpToken: vi.fn(),
}));

vi.mock('../../src/shared/utils/jwt', () => ({
  verifyAccessToken: vi.fn(),
  signAccessToken: vi.fn(),
}));

type QueueAddMock = (
  name: string,
  data: unknown,
  opts?: unknown
) => Promise<Job<unknown, unknown, string>>;

vi.mock('../../src/lib/queue', () => ({
  __esModule: true,
  default: {
    add: vi.fn<QueueAddMock>(),
  },
}));

import { SanitizedUser } from '@/modules/auth/auth.types';
import type { AccessTokenPayload } from '@/shared/utils/jwt';
import emailQueue from '../../src/lib/queue';
import * as authRepository from '../../src/modules/auth/auth.repository';
import * as authService from '../../src/modules/auth/auth.service';
import * as tfaRepository from '../../src/modules/tfa/tfa.repository';
import * as tfaUtil from '../../src/modules/tfa/tfa.util';
import * as userRepository from '../../src/modules/users/users.repository';
import * as cryptoUtils from '../../src/shared/utils/crypto';
import * as jwtUtils from '../../src/shared/utils/jwt';
import * as passwordUtils from '../../src/shared/utils/password';
import * as tokenUtils from '../../src/shared/utils/verification-token';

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
} as unknown as Job<unknown, unknown, string>;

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
    token_hash: 'token-hash',
    prev_token_hash: null,
    prev_token_consumed: false,
    prev_token_grace_until: null,
    rotation_counter: 0,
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

    const sanitizedUser: SanitizedUser = {
      id: 'user-id',
      name: input.name ?? null,
      email: input.email,
      role: 'MEMBER',
      emailVerified: null,
      avatarUrl: null,
    };

    mockedUserRepository.findByEmail.mockResolvedValue(null);
    mockedPasswordUtils.hashPassword.mockResolvedValue('hashed-password');
    mockedUserRepository.createUserWithVerificationToken.mockResolvedValue(
      sanitizedUser
    );
    mockedTokenUtils.generateToken.mockReturnValue('token');
    mockedTokenUtils.hashToken.mockReturnValue('hashed-token');
    mockedEmailQueue.add.mockResolvedValue(queueJobMock);

    const result = await authService.registerUser(input);

    expect(result).toEqual(sanitizedUser);
    expect(mockedUserRepository.findByEmail).toHaveBeenCalledWith(input.email);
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
        expires: expect.any(Date),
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

    const existingUser: PrismaUser = {
      id: 'existing-id',
      name: 'Existing User',
      email: input.email,
      hashedPassword: 'existing-hash',
      emailVerified: null,
      role: 'MEMBER',
      createdAt: new Date('2024-01-01T00:00:00Z'),
      updatedAt: new Date('2024-01-01T00:00:00Z'),
      stripeCustomerId: null,
      avatarUrl: null,
      unconfirmedEmail: null,
    };

    mockedUserRepository.findByEmail.mockResolvedValue(existingUser);

    await expect(authService.registerUser(input)).rejects.toMatchObject({
      statusCode: ErrorCodes.USER.USER_ALREADY_EXISTS.statusCode,
      code: ErrorCodes.USER.USER_ALREADY_EXISTS.code,
    });

    expect(
      mockedUserRepository.createUserWithVerificationToken
    ).not.toHaveBeenCalled();
  });
});

describe('auth.service loginUser', () => {
  const verifiedUser = buildUser({
    emailVerified: new Date(),
    hashedPassword: 'hashed-password',
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns access and refresh tokens when authenticator is inactive', async () => {
    mockedUserRepository.findByEmail.mockResolvedValue(verifiedUser);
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
      token_hash: 'refresh-hash',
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
    mockedUserRepository.findByEmail.mockResolvedValue(verifiedUser);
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
      token_hash: 'refresh-hash',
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
      token_hash: 'old-hash',
      prev_token_hash: null,
      prev_token_consumed: false,
      prev_token_grace_until: null,
      rotation_counter: 1,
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
      token_hash: 'new-refresh-hash',
      expires: new Date(Date.now() + 120_000),
      prev_token_hash: null,
      prev_token_consumed: false,
      prev_token_grace_until: null,
      rotation_counter: 2,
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
      token_hash: 'stored-token-hash',
      prev_token_hash: null,
      prev_token_consumed: false,
      prev_token_grace_until: null,
      rotation_counter: 2,
      user: buildUser({ id: 'user-1', role: 'MEMBER' as Role }),
    });

    mockedCryptoUtils.hmacHash.mockReturnValueOnce('stored-token-hash');
    mockedAuthRepository.findSessionByToken.mockResolvedValue(oldSession);
    mockedCryptoUtils.generateRefreshToken.mockReturnValue('new-refresh');
    mockedCryptoUtils.hmacHash.mockReturnValueOnce('new-refresh-hash');

    const freshSession = buildSession({
      id: 'session-new',
      userId: 'user-1',
      token_hash: 'new-refresh-hash',
      prev_token_hash: null,
      prev_token_consumed: false,
      prev_token_grace_until: null,
      rotation_counter: 0,
      expires: new Date(Date.now() + 120_000),
    });
    mockedAuthRepository.createSession.mockResolvedValue(freshSession);

    const updatedSession = buildSessionWithUser({
      id: freshSession.id,
      userId: freshSession.userId,
      token_hash: freshSession.token_hash,
      prev_token_hash: 'stored-token-hash',
      prev_token_consumed: false,
      prev_token_grace_until: freshSession.prev_token_grace_until,
      rotation_counter: oldSession.rotation_counter + 1,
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
        token_hash: 'new-refresh-hash',
        prev_token_hash: 'stored-token-hash',
        prev_token_consumed: false,
      })
    );
    expect(mockedJwtUtils.signAccessToken).toHaveBeenCalledWith(
      freshSession.id,
      oldSession.user.role
    );
  });

  it('allows grace-period reuse of previous refresh token', async () => {
    const oldSession = buildSessionWithUser({
      id: 'session-old',
      userId: 'user-1',
      expires: new Date(Date.now() + 60_000),
      token_hash: 'stored-token-hash',
      prev_token_hash: 'previous-hash',
      prev_token_consumed: false,
      prev_token_grace_until: new Date(Date.now() - 1_000),
      rotation_counter: 5,
      user: buildUser({ id: 'user-1', role: 'MEMBER' as Role }),
    });

    mockedCryptoUtils.hmacHash.mockReturnValueOnce('stored-token-hash');
    mockedAuthRepository.findSessionByToken.mockResolvedValue(oldSession);
    mockedCryptoUtils.generateRefreshToken.mockReturnValue('rotated-refresh');
    mockedCryptoUtils.hmacHash.mockReturnValueOnce('rotated-hash');

    const sessionWithPrev = buildSession({
      id: 'session-new',
      userId: 'user-1',
      token_hash: 'current-hash',
      prev_token_hash: 'rotated-hash',
      prev_token_consumed: false,
      prev_token_grace_until: new Date(Date.now() - 500),
      rotation_counter: 0,
      expires: new Date(Date.now() + 120_000),
    });
    mockedAuthRepository.createSession.mockResolvedValue(sessionWithPrev);

    const updatedSession = buildSessionWithUser({
      id: sessionWithPrev.id,
      userId: sessionWithPrev.userId,
      token_hash: sessionWithPrev.token_hash,
      prev_token_hash: 'stored-token-hash',
      prev_token_consumed: true,
      prev_token_grace_until: sessionWithPrev.prev_token_grace_until,
      rotation_counter: oldSession.rotation_counter + 1,
      expires: sessionWithPrev.expires,
      issued_at: sessionWithPrev.issued_at,
      last_used_at: sessionWithPrev.last_used_at,
      createdAt: sessionWithPrev.createdAt,
      updatedAt: sessionWithPrev.updatedAt,
      ipAddress: sessionWithPrev.ipAddress,
      userAgent: sessionWithPrev.userAgent,
      user: buildUser({ id: oldSession.user.id, role: oldSession.user.role }),
    });
    mockedAuthRepository.updateSession.mockResolvedValue(updatedSession);
    mockedJwtUtils.signAccessToken.mockReturnValue('rotated-access');

    const result = await authService.sessionRefresh('incoming-refresh');

    expect(result).toEqual({
      accessToken: 'rotated-access',
      refreshToken: 'rotated-refresh',
      refreshExpires: updatedSession.expires,
    });
    expect(mockedAuthRepository.updateSession).toHaveBeenCalledWith(
      expect.objectContaining({
        prev_token_consumed: true,
        prev_token_hash: 'stored-token-hash',
      })
    );
    expect(mockedAuthRepository.deleteSession).not.toHaveBeenCalled();
  });
});
