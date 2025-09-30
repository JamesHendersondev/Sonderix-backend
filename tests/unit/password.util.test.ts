import { describe, it, expect } from 'vitest';
import { hashPassword, comparePassword } from '../../src/shared/utils/password';

describe('password utils', () => {
  it('hashPassword returns a hashed value different from the raw password', async () => {
    const plainPassword = 'PlainPassword123!';

    const hashedPassword = await hashPassword(plainPassword);

    expect(typeof hashedPassword).toBe('string');
    expect(hashedPassword).not.toBe(plainPassword);
    expect(hashedPassword.startsWith('$2')).toBe(true);
  });

  it('comparePassword validates matching and non-matching passwords', async () => {
    const plainPassword = 'AnotherPassword!';
    const hashedPassword = await hashPassword(plainPassword);

    await expect(comparePassword(plainPassword, hashedPassword)).resolves.toBe(
      true
    );
    await expect(
      comparePassword('WrongPassword', hashedPassword)
    ).resolves.toBe(false);
  });
});
