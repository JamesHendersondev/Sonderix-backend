import { randomUUID } from 'node:crypto';

import request from 'supertest';
import createTestAccount, { loginUser } from 'tests/helpers/auth.helper';
import validateResponse from 'tests/utils/responseValidate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import app from '@/app';
import { env } from '@/config/env';
import prisma from '@/lib/prisma';

const BASE_URL = env.TEST_DEFAULT_BASE_PATH;

describe('Auth Security & Edge Cases', () => {
  const originalAuthPoint = process.env.AUTH_POINT;

  beforeAll(() => {
    process.env.AUTH_POINT = '5';
  });

  afterAll(() => {
    if (originalAuthPoint) {
      process.env.AUTH_POINT = originalAuthPoint;
    } else {
      delete process.env.AUTH_POINT;
    }
  });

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

  it('TFA Rate Limiting: Brute force protection', async () => {
    const user = await createTestAccount();
    const cookieHeader = `${user.refreshTokenCookie}; ${user.csrfCookie}`;

    const setupRes = await request(app)
      .post(`${BASE_URL}/tfa/setup`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', user.csrfToken);

    const secret = setupRes.body.data.manualEntryCode as string;
    const { authenticator } = await import('otplib');
    const token = authenticator.generate(secret);

    await request(app)
      .post(`${BASE_URL}/tfa/enable`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', user.csrfToken)
      .send({ token });

    const loginRes = await loginUser({
      email: user.email,
      password: user.password,
    });
    const challengeToken = loginRes.body.data.challengeToken as string;

    let rateLimited = false;
    for (let i = 0; i < 20; i++) {
      const res = await request(app)
        .post(`${BASE_URL}/auth/verify-2fa`)
        .set('Cookie', cookieHeader)
        .send({
          challengeToken,
          tfaCode: '000000',
        });

      if (res.status === 429) {
        rateLimited = true;
        break;
      }
    }

    expect(rateLimited).toBe(true);
  });
  it('Zombie Token Access: Deleted user cannot access API', async () => {
    const user = await createTestAccount();
    const accessToken = user.accessToken;

    const dbUser = await prisma.user.findUniqueOrThrow({
      where: { email: user.email },
    });

    await prisma.session.deleteMany({ where: { userId: dbUser.id } });
    await prisma.authenticator.deleteMany({ where: { userId: dbUser.id } });
    await prisma.subscription.deleteMany({ where: { userId: dbUser.id } });
    await prisma.verificationToken.deleteMany({
      where: { identifier: dbUser.id },
    });
    await prisma.user.delete({ where: { id: dbUser.id } });

    const res = await request(app)
      .get(`${BASE_URL}/users/me`)
      .set('Authorization', `Bearer ${accessToken}`);

    expect([401, 404]).toContain(res.status);
  });

  it('User Agent Resilience: Handles null User-Agent gracefully', async () => {
    const user = await createTestAccount();
    const dbUser = await prisma.user.findUniqueOrThrow({
      where: { email: user.email },
    });

    await prisma.session.create({
      data: {
        userId: dbUser.id,
        tokenHash: `hash_${randomUUID()}`,
        expires: new Date(Date.now() + 10000),
        ipAddress: '127.0.0.1',
        ipCountry: 'Unknown',
        userAgent: null,
      },
    });

    const res = await request(app)
      .get(`${BASE_URL}/auth/sessions`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('Cookie', `${user.refreshTokenCookie}; ${user.csrfCookie}`)
      .set('X-CSRF-Token', user.csrfToken);

    validateResponse(res, 'S-AUTH.SESSIONS_LISTED');
    expect(res.body.data.sessions.length).toBeGreaterThanOrEqual(2);
  });
});
