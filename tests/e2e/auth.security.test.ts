import request from 'supertest';
import createTestAccount from 'tests/helpers/auth.helper';
import validateResponse from 'tests/utils/responseValidate';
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

  it('Session IDOR: User A cannot delete User B session', async () => {
    const userA = await createTestAccount();
    const userB = await createTestAccount();

    const userBRecord = await prisma.user.findUniqueOrThrow({
      where: { email: userB.email },
      include: { sessions: true },
    });
    const userBSessionId = userBRecord.sessions[0].id;

    const res = await request(app)
      .delete(`${BASE_URL}/auth/sessions/${userBSessionId}`)
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .set('Cookie', `${userA.refreshTokenCookie}; ${userA.csrfCookie}`)
      .set('X-CSRF-Token', userA.csrfToken);

    validateResponse(res, 'S-AUTH.SESSION_REVOKED');

    const sessionCheck = await prisma.session.findUnique({
      where: { id: userBSessionId },
    });
    expect(sessionCheck).not.toBeNull();
  });
});
