import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Job } from 'bullmq';
import ErrorCodes from '../../src/shared/constants/error-codes';
import type { User } from '@prisma/client';

vi.mock('../../src/modules/users/users.repository', () => ({
  findByEmail: vi.fn(),
  createUser: vi.fn(),
  createVerificationToken: vi.fn(),
}));

vi.mock('../../src/shared/utils/password', () => ({
  hashPassword: vi.fn(),
  comparePassword: vi.fn(),
}));

vi.mock('../../src/shared/utils/verification-token', () => ({
  generateToken: vi.fn(),
  hashToken: vi.fn(),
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

import * as authService from '../../src/modules/auth/auth.service';
import * as userRepository from '../../src/modules/users/users.repository';
import * as passwordUtils from '../../src/shared/utils/password';
import * as tokenUtils from '../../src/shared/utils/verification-token';
import emailQueue from '../../src/lib/queue';
import { SanitizedUser } from '@/modules/auth/auth.types';

const mockedUserRepository = vi.mocked(userRepository);
const mockedPasswordUtils = vi.mocked(passwordUtils);
const mockedTokenUtils = vi.mocked(tokenUtils);
const mockedEmailQueue = vi.mocked(emailQueue);

const queueJobMock = {
  id: 'job-id',
  name: 'send-verification-email',
} as unknown as Job<unknown, unknown, string>;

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

    const createdUser: User = {
      id: 'user-id',
      name: input.name ?? null,
      email: input.email,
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

    mockedUserRepository.findByEmail.mockResolvedValue(null);
    mockedPasswordUtils.hashPassword.mockResolvedValue('hashed-password');
    mockedUserRepository.createUser.mockResolvedValue(createdUser);
    mockedTokenUtils.generateToken.mockReturnValue('token');
    mockedTokenUtils.hashToken.mockReturnValue('hashed-token');
    mockedUserRepository.createVerificationToken.mockResolvedValue();
    mockedEmailQueue.add.mockResolvedValue(queueJobMock);

    const result = await authService.registerUser(input);

    expect(result).toEqual(sanitizedUser);
    expect(mockedUserRepository.findByEmail).toHaveBeenCalledWith(input.email);
    expect(mockedPasswordUtils.hashPassword).toHaveBeenCalledWith(
      input.password
    );
    expect(mockedUserRepository.createUser).toHaveBeenCalledWith({
      name: input.name,
      email: input.email,
      hashedPassword: 'hashed-password',
    });
    expect(mockedUserRepository.createVerificationToken).toHaveBeenCalledWith({
      userID: createdUser.id,
      email: input.email,
      token: 'hashed-token',
      purpose: 'EMAIL_VERIFICATION',
    });
    expect(mockedEmailQueue.add).toHaveBeenCalledWith(
      'send-verification-email',
      expect.objectContaining({
        email: input.email,
        name: createdUser.name,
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

    const existingUser: User = {
      id: 'existing-id',
      name: 'Existing User',
      email: input.email,
      hashedPassword: 'existing-hash',
      emailVerified: null,
      role: 'MEMBER',
      createdAt: new Date('2024-01-01T00:00:00Z'),
      updatedAt: new Date('2024-01-01T00:00:00Z'),
      stripeCustomerId: null,
    };

    mockedUserRepository.findByEmail.mockResolvedValue(existingUser);

    await expect(authService.registerUser(input)).rejects.toMatchObject({
      statusCode: ErrorCodes.USER.USER_ALREADY_EXISTS.statusCode,
      code: ErrorCodes.USER.USER_ALREADY_EXISTS.code,
    });

    expect(mockedUserRepository.createUser).not.toHaveBeenCalled();
  });
});
