import type { Session, User } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AuditService } from '@/modules/audit/audit.service';
import type { AuthRepository } from '@/modules/auth/auth.repository';
import { AuthService } from '@/modules/auth/auth.service';
import type { SocialProfile } from '@/modules/auth/auth.types';
import type { TfaRepository } from '@/modules/tfa/tfa.repository';
import type { UserGuardService } from '@/modules/users/user-guard.service';
import type { UserRepository } from '@/modules/users/users.repository';
import * as cryptoModel from '@/shared/utils/crypto';
import getCountryFromIp from '@/shared/utils/geoip.util';
import * as jwtUtils from '@/shared/utils/jwt';

vi.mock('@/shared/utils/crypto', () => ({
  generateRefreshToken: vi.fn(),
  hmacHash: vi.fn(),
}));

vi.mock('@/shared/utils/geoip.util', () => ({
  default: vi.fn(),
}));

vi.mock('@/shared/utils/jwt', () => ({
  signAccessToken: vi.fn(),
}));

describe('AuthService - Social Login', () => {
  let authService: AuthService;

  const mockAuthRepository = {
    findUserByProvider: vi.fn(),
    createAccount: vi.fn(),
    createSession: vi.fn(),
  } as unknown as AuthRepository;

  const mockUserRepository = {
    findFullUser: vi.fn(),
    createUser: vi.fn(),
  } as unknown as UserRepository;

  const mockTfaRepository = {} as unknown as TfaRepository;
  const mockUserGuardService = {} as unknown as UserGuardService;
  const mockAuditService = {
    log: vi.fn(),
  } as unknown as AuditService;

  beforeEach(() => {
    vi.clearAllMocks();
    authService = new AuthService(
      mockAuthRepository,
      mockTfaRepository,
      mockUserGuardService,
      mockUserRepository,
      mockAuditService
    );

    vi.mocked(cryptoModel.generateRefreshToken).mockReturnValue('mock-refresh');
    vi.mocked(cryptoModel.hmacHash).mockReturnValue('mock-hash');
    vi.mocked(getCountryFromIp).mockReturnValue('US');
    vi.mocked(jwtUtils.signAccessToken).mockReturnValue('mock-access');

    const mockSession = {
      id: 'session-123',
      expires: new Date(),
    } as unknown as Session;

    vi.mocked(mockAuthRepository.createSession).mockResolvedValue(mockSession);
  });

  const profile: SocialProfile = {
    email: 'social@example.com',
    name: 'Social User',
    providerAccountId: '12345',
  };

  const mockUser = {
    id: 'user-123',
    email: 'social@example.com',
    role: 'MEMBER',
    status: 'ACTIVE',
  } as User;

  // Helper type for the complex return type of findFullUser
  type FullUser = Awaited<ReturnType<UserRepository['findFullUser']>>;

  it('should log in an existing linked user', async () => {
    vi.mocked(mockAuthRepository.findUserByProvider).mockResolvedValue(
      mockUser
    );

    const result = await authService.handleSocialLogin(
      'google',
      profile,
      '127.0.0.1'
    );

    expect(mockAuthRepository.findUserByProvider).toHaveBeenCalledWith(
      'google',
      '12345'
    );
    expect(mockUserRepository.findFullUser).not.toHaveBeenCalled();
    expect(mockAuthRepository.createAccount).not.toHaveBeenCalled();
    expect(result.accessToken).toBe('mock-access');
  });

  it('should link account if user exists by email but not provider', async () => {
    vi.mocked(mockAuthRepository.findUserByProvider).mockResolvedValue(null);
    vi.mocked(mockUserRepository.findFullUser).mockResolvedValue(
      mockUser as unknown as FullUser
    );

    const result = await authService.handleSocialLogin(
      'google',
      profile,
      '127.0.0.1'
    );

    expect(mockAuthRepository.findUserByProvider).toHaveBeenCalled();
    expect(mockUserRepository.findFullUser).toHaveBeenCalledWith({
      email: profile.email,
    });
    expect(mockAuthRepository.createAccount).toHaveBeenCalledWith({
      userId: mockUser.id,
      provider: 'google',
      type: 'oauth',
      providerAccountId: profile.providerAccountId,
    });
    expect(result.accessToken).toBe('mock-access');
  });

  it('should create new user and link account if user does not exist', async () => {
    vi.mocked(mockAuthRepository.findUserByProvider).mockResolvedValue(null);
    vi.mocked(mockUserRepository.findFullUser)
      .mockResolvedValueOnce(null) // First check by email returns null
      .mockResolvedValueOnce(mockUser as unknown as FullUser); // Second check after creation returns user

    vi.mocked(mockUserRepository.createUser).mockResolvedValue({
      id: 'user-123',
      email: 'social@example.com',
      name: null,
      role: 'MEMBER',
      emailVerified: null,
      avatarUrl: null,
    });

    const result = await authService.handleSocialLogin(
      'google',
      profile,
      '127.0.0.1'
    );

    expect(mockUserRepository.createUser).toHaveBeenCalledWith({
      email: profile.email,
      name: profile.name,
      emailVerified: expect.any(Date) as Date,
    });
    expect(mockAuthRepository.createAccount).toHaveBeenCalledWith({
      userId: mockUser.id,
      provider: 'google',
      type: 'oauth',
      providerAccountId: profile.providerAccountId,
    });
    expect(result.accessToken).toBe('mock-access');
  });

  it('should throw FORBIDDEN if the user account is LOCKED', async () => {
    const lockedUser = { ...mockUser, status: 'LOCKED' } as User;
    vi.mocked(mockAuthRepository.findUserByProvider).mockResolvedValue(
      lockedUser
    );

    await expect(
      authService.handleSocialLogin('google', profile, '127.0.0.1')
    ).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });

    expect(mockAuthRepository.createSession).not.toHaveBeenCalled();
  });

  it('should throw FORBIDDEN if the user account is DISABLED', async () => {
    const disabledUser = { ...mockUser, status: 'DISABLED' } as User;
    vi.mocked(mockAuthRepository.findUserByProvider).mockResolvedValue(
      disabledUser
    );

    await expect(
      authService.handleSocialLogin('google', profile, '127.0.0.1')
    ).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });

    expect(mockAuthRepository.createSession).not.toHaveBeenCalled();
  });
});
