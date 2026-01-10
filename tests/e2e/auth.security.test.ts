import request from 'supertest';
import createTestAccount from 'tests/helpers/auth.helper';
import { findUserSession } from 'tests/utils/database.utils';
import validateResponse from 'tests/utils/responseValidate';
import { describe, expect, it } from 'vitest';

import app from '@/app';
import { env } from '@/config/env';
import prisma from '@/lib/prisma';

const BASE_URL = env.TEST_DEFAULT_BASE_PATH;

describe('Security Edge Cases', () => {
  it('Race Condition: Should handle concurrent refresh token requests gracefully', async () => {
    const user = await createTestAccount();

    const results = await Promise.all([
      request(app)
        .post(`${BASE_URL}/auth/refresh`)
        .set('Cookie', `${user.refreshTokenCookie}; ${user.csrfCookie}`)
        .set('X-CSRF-Token', user.accessToken),
      request(app)
        .post(`${BASE_URL}/auth/refresh`)
        .set('Cookie', `${user.refreshTokenCookie}; ${user.csrfCookie}`)
        .set('X-CSRF-Token', user.accessToken),
      request(app)
        .post(`${BASE_URL}/auth/refresh`)
        .set('Cookie', `${user.refreshTokenCookie}; ${user.csrfCookie}`)
        .set('X-CSRF-Token', user.accessToken),
    ]);

    const successes = results.filter((r) => r.status === 200);
    expect(successes.length).toBeGreaterThanOrEqual(1);

    const session = await findUserSession(user.email);
    expect(session).toBeDefined();
  });

  it("IDOR: User A cannot revoke User B's session", async () => {
    const userA = await createTestAccount();
    const userB = await createTestAccount();

    const sessionB = await findUserSession(userB.email);

    await request(app)
      .delete(`${BASE_URL}/auth/sessions/${sessionB.id}`)
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .set('Cookie', userA.csrfCookie)
      .set('X-CSRF-Token', userA.csrfToken);

    const checkSessionB = await prisma.session.findUnique({
      where: { id: sessionB.id },
    });
    expect(checkSessionB).not.toBeNull();
  });

  it('Zombie Token: Deleted user cannot access protected routes', async () => {
    const user = await createTestAccount();

    await prisma.session.deleteMany({ where: { user: { email: user.email } } });
    await prisma.user.delete({ where: { email: user.email } });

    const res = await request(app)
      .get(`${BASE_URL}/users/me`)
      .set('Authorization', `Bearer ${user.accessToken}`);

    expect([401, 404]).toContain(res.status);
  });

  it('User Agent Resilience: Should handle null/weird User Agents', async () => {
    const user = await createTestAccount();
    const session = await findUserSession(user.email);

    await prisma.session.update({
      where: { id: session.id },
      data: { userAgent: null },
    });

    const res = await request(app)
      .get(`${BASE_URL}/auth/sessions`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('Cookie', user.csrfCookie)
      .set('X-CSRF-Token', user.csrfToken);

    validateResponse(res, 'S-AUTH.SESSIONS_LISTED');
    const sessionData = (
      res.body.data.sessions as { id: string; device: string | null }[]
    ).find((s) => s.id === session.id);
    expect(sessionData?.device).toBeNull();
  });
});
