import { randomUUID } from 'node:crypto';

import request from 'supertest';
import createTestAccount, { loginUser } from 'tests/helpers/auth.helper';
import { findUserSession } from 'tests/utils/database.utils';
import validateResponse from 'tests/utils/responseValidate';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest';

import app from '@/app';
import { env } from '@/config/env';
import prisma from '@/lib/prisma';
import redis from '@/lib/redis';

const BASE_URL = env.TEST_DEFAULT_BASE_PATH;

describe('Security Edge Cases', () => {
  const originalAuthPoint = process.env.AUTH_POINT;

  beforeAll(() => {
    process.env.AUTH_POINT = '5';
  });

  beforeEach(async () => {
    if (redis.status === 'ready') {
      const keys = await redis.keys('*_tier:*');
      if (keys.length > 0) {
        await redis.del(...keys);
      }
    }
  });

  afterEach(async () => {
    if (redis.status === 'ready') {
      const keys = await redis.keys('*_tier:*');
      if (keys.length > 0) {
        await redis.del(...keys);
      }
    }
  });

  afterAll(() => {
    if (originalAuthPoint) {
      process.env.AUTH_POINT = originalAuthPoint;
    } else {
      delete process.env.AUTH_POINT;
    }
  });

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

  it('Zombie Token: Deleted user cannot access protected routes', async () => {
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

  it('User Agent Resilience: Should handle null/weird User Agents', async () => {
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
      .set('Cookie', user.csrfCookie)
      .set('X-CSRF-Token', user.csrfToken);

    validateResponse(res, 'S-AUTH.SESSIONS_LISTED');
    const sessionData = (
      res.body.data.sessions as { id: string; device: string | null }[]
    ).find((s) => s.device === null);
    expect(sessionData).toBeDefined();
    expect(sessionData?.device).toBeNull();
  });
});
