import request from 'supertest';
import createTestAccount from 'tests/helpers/auth.helper';
import { describe, expect, it } from 'vitest';

import app from '@/app';
import { env } from '@/config/env';
import prisma from '@/lib/prisma';

const BASE_URL = env.TEST_DEFAULT_BASE_PATH;

describe('Auth Security & Edge Cases', () => {
  it('Concurrency / Race Condition: Multiple simultaneous refresh requests should resolve gracefully', async () => {
    const user = await createTestAccount();

    const promises = Array.from({ length: 3 }).map(() =>
      request(app)
        .post(`${BASE_URL}/auth/refresh`)
        .set('Cookie', `${user.refreshTokenCookie}; ${user.csrfCookie}`)
        .set('X-CSRF-Token', user.accessToken)
    );

    const responses = await Promise.all(promises);

    const successCount = responses.filter((r) => r.status === 200).length;
    expect(successCount).toBeGreaterThanOrEqual(1);

    const dbUser = await prisma.user.findUnique({
      where: { email: user.email },
    });

    if (!dbUser) {
      throw new Error('User not found in DB');
    }

    const dbSession = await prisma.session.findFirst({
      where: { userId: dbUser.id },
    });

    expect(dbSession).not.toBeNull();
  });
});
