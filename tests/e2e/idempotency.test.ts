import { randomUUID } from 'crypto';
import request from 'supertest';
import createTestAccount from 'tests/helpers/auth.helper';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import app from '@/app';
import { env } from '@/config/env';
import redis from '@/lib/redis';

const BASE_URL = env.TEST_DEFAULT_BASE_PATH;

const settle = async (): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, 500));

vi.mock('stripe', () => {
  return {
    default: vi.fn(() => ({
      customers: {
        create: vi.fn().mockImplementation(() => {
          return {
            id: `cus_${randomUUID()}`,
            object: 'customer',
          };
        }),
      },
      checkout: {
        sessions: {
          create: vi.fn().mockResolvedValue({
            id: 'cs_test',
            url: 'https://example.com/checkout',
          }),
        },
      },
    })),
  };
});

describe('Idempotency Middleware', () => {
  beforeEach(async () => {
    if (redis.status === 'ready') {
      const keys = await redis.keys('idempotency:*');
      if (keys.length > 0) {
        await redis.del(...keys);
      }
    }
  });

  afterEach(async () => {
    if (redis.status === 'ready') {
      const keys = await redis.keys('idempotency:*');
      if (keys.length > 0) {
        await redis.del(...keys);
      }
    }
  });

  it('should return cached response for duplicate requests with same key', async () => {
    const user = await createTestAccount();
    const idempotencyKey = randomUUID();
    const payload = { plan: 'PRO' };

    const res1 = await request(app)
      .post(`${BASE_URL}/billing/create-checkout-session`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('Cookie', `${user.refreshTokenCookie}; ${user.csrfCookie}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Idempotency-Key', idempotencyKey)
      .send(payload);

    expect(res1.status).toBe(200);

    await settle();

    const res2 = await request(app)
      .post(`${BASE_URL}/billing/create-checkout-session`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('Cookie', `${user.refreshTokenCookie}; ${user.csrfCookie}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Idempotency-Key', idempotencyKey)
      .send(payload);

    expect(res2.status).toBe(200);
    expect(res2.header['x-cache']).toBe('HIT');
    expect(res2.body).toEqual(res1.body);
  });

  it('should process request normally if Idempotency-Key is different', async () => {
    const user = await createTestAccount();

    const res1 = await request(app)
      .post(`${BASE_URL}/billing/create-checkout-session`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('Cookie', `${user.refreshTokenCookie}; ${user.csrfCookie}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Idempotency-Key', randomUUID())
      .send({ plan: 'PRO' });

    expect(res1.status).toBe(200);

    await settle();

    const res2 = await request(app)
      .post(`${BASE_URL}/billing/create-checkout-session`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('Cookie', `${user.refreshTokenCookie}; ${user.csrfCookie}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Idempotency-Key', randomUUID())
      .send({ plan: 'PRO' });

    expect(res2.status).toBe(200);
    expect(res2.header['x-cache']).toBeUndefined();
  });

  it('should work for unauthenticated routes (scoped by IP)', async () => {
    const idempotencyKey = randomUUID();
    const body = {
      email: `idempotency_${randomUUID()}@test.com`,
      password: 'Password123!',
      name: 'Idempotency User',
    };

    const res1 = await request(app)
      .post(`${BASE_URL}/auth/register`)
      .set('Idempotency-Key', idempotencyKey)
      .send(body);

    expect(res1.status).toBe(201);

    await settle();

    const res2 = await request(app)
      .post(`${BASE_URL}/auth/register`)
      .set('Idempotency-Key', idempotencyKey)
      .send(body);

    expect(res2.status).toBe(201);
    expect(res2.header['x-cache']).toBe('HIT');
    expect(res2.body).toEqual(res1.body);
  });
});
