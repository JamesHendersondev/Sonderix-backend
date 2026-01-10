import { container } from 'tsyringe';
import { beforeEach, describe, expect, it } from 'vitest';

import prisma from '@/lib/prisma';
import { UserRepository } from '@/modules/users/users.repository';
import { comparePassword, hashPassword } from '@/shared/utils/password';

const userRepository = container.resolve(UserRepository);

const tables = [
  '"VerificationToken"',
  '"Session"',
  '"Authenticator"',
  '"Subscription"',
  '"User"',
];

describe('auth repository integration', () => {
  beforeEach(async () => {
    await prisma.$executeRawUnsafe(
      `TRUNCATE TABLE ${tables.join(', ')} RESTART IDENTITY CASCADE`
    );
  });

  it('persists and returns a sanitized user via createUser', async () => {
    const plainPassword = 'Integrat3Password!';
    const hashedPassword = await hashPassword(plainPassword);
    const email = 'integration-user@example.com';

    const user = await userRepository.createUser({
      name: 'Integration User',
      email,
      hashedPassword,
    });

    const dbUser = await userRepository.findFullUser({ email: email });

    if (!dbUser) throw new Error('User Not Found');

    expect(user).toMatchObject({
      id: expect.any(String) as string,
      email,
      name: 'Integration User',
    });
    expect(user).not.toHaveProperty('hashedPassword');
    expect(dbUser).not.toBeNull();
    expect(dbUser.email).toBe(email);
    expect(dbUser.hashedPassword).not.toBe(plainPassword);
    expect(dbUser.hashedPassword).not.toBeNull();
    if (dbUser.hashedPassword) {
      expect(await comparePassword(plainPassword, dbUser.hashedPassword)).toBe(
        true
      );
    }
  });
});
