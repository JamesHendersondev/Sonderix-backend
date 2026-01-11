import { randomUUID } from 'crypto';
import { authenticator } from 'otplib';
import request from 'supertest';
import createTestAccount, { makeRegisterBody } from 'tests/helpers/auth.helper';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import app from '@/app';
import { env } from '@/config/env';
import { logger } from '@/lib/logger';
import redis from '@/lib/redis';

const BASE_URL = env.TEST_DEFAULT_BASE_PATH;

const { createCustomerSpy, createSessionSpy } = vi.hoisted(() => ({
  createCustomerSpy: vi.fn(),
  createSessionSpy: vi.fn(),
}));

vi.mock('stripe', () => ({
  default: vi.fn(() => ({
    customers: {
      create: createCustomerSpy,
    },
    checkout: {
      sessions: {
        create: createSessionSpy,
      },
    },
  })),
}));

const settle = async (ms = 200): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

describe('Idempotency Middleware', () => {
  beforeEach(async () => {
    vi.clearAllMocks();

    createCustomerSpy.mockResolvedValue({ id: `cus_${randomUUID()}` });
    createSessionSpy.mockResolvedValue({
      id: `cs_test_${randomUUID()}`,
      url: 'https://example.com/checkout_session',
    });

    if (redis.status === 'ready') {
      const keys = await redis.keys('idempotency:*');
      if (keys.length > 0) {
        await redis.del(...keys);
      }
    }
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    if (redis.status === 'ready') {
      const keys = await redis.keys('idempotency:*');
      if (keys.length > 0) {
        await redis.del(...keys);
      }
    }
  });

  describe('Core Functionality', () => {
    it('should cache a successful response and return it on the second request', async () => {
      const user = await createTestAccount();
      const idempotencyKey = randomUUID();

      const setupRes = await request(app)
        .post(`${BASE_URL}/tfa/setup`)
        .set('Authorization', `Bearer ${user.accessToken}`)
        .set('Cookie', `${user.refreshTokenCookie}; ${user.csrfCookie}`)
        .set('X-CSRF-Token', user.csrfToken);

      const secret = setupRes.body.data.manualEntryCode as string;
      const token = authenticator.generate(secret);

      const res1 = await request(app)
        .post(`${BASE_URL}/tfa/enable`)
        .set('Authorization', `Bearer ${user.accessToken}`)
        .set('Cookie', `${user.refreshTokenCookie}; ${user.csrfCookie}`)
        .set('X-CSRF-Token', user.csrfToken)
        .set('Idempotency-Key', idempotencyKey)
        .send({ token });

      expect(res1.status).toBe(200);
      expect(res1.header['x-cache']).toBeUndefined();
      expect(res1.body.data.recoveryCodes).toHaveLength(8);

      await settle();

      const res2 = await request(app)
        .post(`${BASE_URL}/tfa/enable`)
        .set('Authorization', `Bearer ${user.accessToken}`)
        .set('Cookie', `${user.refreshTokenCookie}; ${user.csrfCookie}`)
        .set('X-CSRF-Token', user.csrfToken)
        .set('Idempotency-Key', idempotencyKey)
        .send({ token });

      expect(res2.status).toBe(200);
      expect(res2.header['x-cache']).toBe('HIT');
      expect(res2.body).toEqual(res1.body);
    });

    it('should cache error responses and return them on retry', async () => {
      const user = await createTestAccount();
      const idempotencyKey = randomUUID();

      await request(app)
        .post(`${BASE_URL}/tfa/setup`)
        .set('Authorization', `Bearer ${user.accessToken}`)
        .set('Cookie', `${user.refreshTokenCookie}; ${user.csrfCookie}`)
        .set('X-CSRF-Token', user.csrfToken);

      const res1 = await request(app)
        .post(`${BASE_URL}/tfa/enable`)
        .set('Authorization', `Bearer ${user.accessToken}`)
        .set('Cookie', `${user.refreshTokenCookie}; ${user.csrfCookie}`)
        .set('X-CSRF-Token', user.csrfToken)
        .set('Idempotency-Key', idempotencyKey)
        .send({ token: '000000' });

      expect(res1.status).toBe(401);
      expect(res1.header['x-cache']).toBeUndefined();

      await settle();

      const res2 = await request(app)
        .post(`${BASE_URL}/tfa/enable`)
        .set('Authorization', `Bearer ${user.accessToken}`)
        .set('Cookie', `${user.refreshTokenCookie}; ${user.csrfCookie}`)
        .set('X-CSRF-Token', user.csrfToken)
        .set('Idempotency-Key', idempotencyKey)
        .send({ token: '000000' });

      expect(res2.status).toBe(401);
      expect(res2.header['x-cache']).toBe('HIT');
      expect(res2.body).toEqual(res1.body);
    });
  });

  describe('Advanced Edge Cases & Resiliency', () => {
    it('should re-process the request if the cache key has expired (simulation)', async () => {
      const idempotencyKey = randomUUID();
      const body = makeRegisterBody();

      const res1 = await request(app)
        .post(`${BASE_URL}/auth/register`)
        .set('Idempotency-Key', idempotencyKey)
        .send(body);

      expect(res1.status).toBe(201);
      expect(res1.header['x-cache']).toBeUndefined();

      await settle();

      const res2 = await request(app)
        .post(`${BASE_URL}/auth/register`)
        .set('Idempotency-Key', idempotencyKey)
        .send(body);

      expect(res2.status).toBe(201);
      expect(res2.header['x-cache']).toBe('HIT');

      const cacheKey = `idempotency:127.0.0.1:/api/v1/auth/register:${idempotencyKey}`;
      await redis.del(cacheKey);

      const res3 = await request(app)
        .post(`${BASE_URL}/auth/register`)
        .set('Idempotency-Key', idempotencyKey)
        .send(body);

      expect(res3.status).toBe(409);
      expect(res3.header['x-cache']).toBeUndefined();
      expect(res3.body.code).toBe('USER_ALREADY_EXISTS');
    });

    it('should ignore a changed payload on a retry with the same key', async () => {
      const user = await createTestAccount();
      const idempotencyKey = randomUUID();

      const res1 = await request(app)
        .post(`${BASE_URL}/billing/create-checkout-session`)
        .set('Authorization', `Bearer ${user.accessToken}`)
        .set('Cookie', `${user.refreshTokenCookie}; ${user.csrfCookie}`)
        .set('X-CSRF-Token', user.csrfToken)
        .set('Idempotency-Key', idempotencyKey)
        .send({ plan: 'PRO' });

      expect(res1.status).toBe(200);
      expect(res1.header['x-cache']).toBeUndefined();

      await settle();

      const res2 = await request(app)
        .post(`${BASE_URL}/billing/create-checkout-session`)
        .set('Authorization', `Bearer ${user.accessToken}`)
        .set('Cookie', `${user.refreshTokenCookie}; ${user.csrfCookie}`)
        .set('X-CSRF-Token', user.csrfToken)
        .set('Idempotency-Key', idempotencyKey)
        .send({ plan: 'ENTERPRISE' });

      expect(res2.status).toBe(200);
      expect(res2.header['x-cache']).toBe('HIT');
      expect(res2.body).toEqual(res1.body);
    });

    it('should gracefully handle Redis failure and process the request', async () => {
      const getSpy = vi
        .spyOn(redis, 'get')
        .mockRejectedValue(new Error('Redis down'));
      const setexSpy = vi
        .spyOn(redis, 'setex')
        .mockRejectedValue(new Error('Redis down'));
      const loggerSpy = vi.spyOn(logger, 'error');

      const idempotencyKey = randomUUID();
      const body = makeRegisterBody();

      const res1 = await request(app)
        .post(`${BASE_URL}/auth/register`)
        .set('Idempotency-Key', idempotencyKey)
        .send(body);

      await settle();

      expect(res1.status).toBe(201);
      expect(res1.header['x-cache']).toBeUndefined();
      expect(getSpy).toHaveBeenCalledTimes(1);
      expect(setexSpy).toHaveBeenCalledTimes(1);
      expect(loggerSpy).toHaveBeenCalledWith(
        expect.any(Object),
        'Failed to cache idempotent response'
      );

      const res2 = await request(app)
        .post(`${BASE_URL}/auth/register`)
        .set('Idempotency-Key', idempotencyKey)
        .send(body);

      expect(res2.status).toBe(409);
      expect(res2.header['x-cache']).toBeUndefined();
      expect(getSpy).toHaveBeenCalledTimes(2);
    });
  });

  describe('Scope Validation', () => {
    it('should not return a cached response for different users with the same key', async () => {
      const userA = await createTestAccount();
      const userB = await createTestAccount();
      const idempotencyKey = randomUUID();

      const resA = await request(app)
        .post(`${BASE_URL}/users/me/email`)
        .set('Authorization', `Bearer ${userA.accessToken}`)
        .set('Cookie', `${userA.refreshTokenCookie}; ${userA.csrfCookie}`)
        .set('X-CSRF-Token', userA.csrfToken)
        .set('Idempotency-Key', idempotencyKey)
        .send({
          newEmail: `new_a_${userA.email}`,
          currentPassword: userA.password,
        });

      expect(resA.status).toBe(200);
      expect(resA.header['x-cache']).toBeUndefined();

      await settle();

      const resB = await request(app)
        .post(`${BASE_URL}/users/me/email`)
        .set('Authorization', `Bearer ${userB.accessToken}`)
        .set('Cookie', `${userB.refreshTokenCookie}; ${userB.csrfCookie}`)
        .set('X-CSRF-Token', userB.csrfToken)
        .set('Idempotency-Key', idempotencyKey)
        .send({
          newEmail: `new_b_${userB.email}`,
          currentPassword: userB.password,
        });

      expect(resB.status).toBe(200);
      expect(resB.header['x-cache']).toBeUndefined();
    });

    it('should not return a cached response for different endpoints with the same key', async () => {
      const user = await createTestAccount();
      const idempotencyKey = randomUUID();

      const res1 = await request(app)
        .post(`${BASE_URL}/billing/create-checkout-session`)
        .set('Authorization', `Bearer ${user.accessToken}`)
        .set('Cookie', `${user.refreshTokenCookie}; ${user.csrfCookie}`)
        .set('X-CSRF-Token', user.csrfToken)
        .set('Idempotency-Key', idempotencyKey)
        .send({ plan: 'PRO' });

      expect(res1.status).toBe(200);
      expect(res1.header['x-cache']).toBeUndefined();

      await settle();

      const res2 = await request(app)
        .post(`${BASE_URL}/users/me/email`)
        .set('Authorization', `Bearer ${user.accessToken}`)
        .set('Cookie', `${user.refreshTokenCookie}; ${user.csrfCookie}`)
        .set('X-CSRF-Token', user.csrfToken)
        .set('Idempotency-Key', idempotencyKey)
        .send({
          newEmail: `new_${user.email}`,
          currentPassword: user.password,
        });

      expect(res2.status).toBe(200);
      expect(res2.header['x-cache']).toBeUndefined();
    });
  });
});
