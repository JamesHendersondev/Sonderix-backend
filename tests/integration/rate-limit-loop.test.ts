import type { Response } from 'supertest';
import request from 'supertest';
import createTestAccount, { makeRegisterBody } from 'tests/helpers/auth.helper';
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
import redis from '@/lib/redis';

const originalGlobalPoint = process.env.GLOBAL_POINT;
const originalAuthPoint = process.env.AUTH_POINT;
const originalIdentityPoint = process.env.IDENTITY_POINT;
const originalSensitivePoint = process.env.SENSITIVE_POINT;

const BASE_URL = env.TEST_DEFAULT_BASE_PATH;

const rateLimitHeadersCheck = (response: Response) => {
  expect(response.headers['ratelimit-limit']).toBeDefined();
  expect(response.headers['ratelimit-remaining']).toBe('0');
  expect(response.headers['retry-after']).toBeDefined();
};

describe('Rate Limiting', () => {
  beforeAll(() => {
    process.env.GLOBAL_POINT = '6';
    process.env.AUTH_POINT = '15';
    process.env.IDENTITY_POINT = '4';
    process.env.SENSITIVE_POINT = '3';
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
    if (originalGlobalPoint !== undefined) {
      process.env.GLOBAL_POINT = originalGlobalPoint;
    } else {
      delete process.env.GLOBAL_POINT;
    }

    if (originalAuthPoint !== undefined) {
      process.env.AUTH_POINT = originalAuthPoint;
    } else {
      delete process.env.AUTH_POINT;
    }

    if (originalIdentityPoint !== undefined) {
      process.env.IDENTITY_POINT = originalIdentityPoint;
    } else {
      delete process.env.IDENTITY_POINT;
    }

    if (originalSensitivePoint !== undefined) {
      process.env.SENSITIVE_POINT = originalSensitivePoint;
    } else {
      delete process.env.SENSITIVE_POINT;
    }
  });

  it('should return 429 after too many requests on Identity route', async () => {
    const user = await createTestAccount();
    let recentResponse: Response = {} as Response;

    for (let i = 0; i <= 4; i++) {
      const response = await request(app)
        .get(`${BASE_URL}/users/me`)
        .set('Authorization', `Bearer ${user.accessToken}`);

      recentResponse = response;
    }

    validateResponse(recentResponse, 'E-GENERAL.RATE_LIMIT_EXCEEDED');
    rateLimitHeadersCheck(recentResponse);
  });

  it('should return 429 after too many requests on Sensitive route', async () => {
    const user = await createTestAccount();
    let recentResponse: Response = {} as Response;

    for (let i = 0; i <= 3; i++) {
      const response = await request(app)
        .patch(`${BASE_URL}/users/me/password`)
        .set('Authorization', `Bearer ${user.accessToken}`)
        .set('X-CSRF-Token', user.csrfToken)
        .set('Cookie', user.csrfCookie)
        .send({
          currentPassword: user.password,
          newPassword: '2026NewPass$@530',
        });

      recentResponse = response;
    }

    validateResponse(recentResponse, 'E-GENERAL.RATE_LIMIT_EXCEEDED');
    rateLimitHeadersCheck(recentResponse);
  });

  it('should return 429 after too many requests on GLOBAL route', async () => {
    let recentResponse: Response = {} as Response;

    for (let i = 0; i <= 6; i++) {
      const response = await request(app).get(`${BASE_URL}/health`);
      recentResponse = response;
    }

    validateResponse(recentResponse, 'E-GENERAL.RATE_LIMIT_EXCEEDED');
    rateLimitHeadersCheck(recentResponse);
  });

  it('should return 429 after too many requests on Auth route', async () => {
    let recentResponse: Response = {} as Response;

    for (let i = 0; i <= 6; i++) {
      const body = makeRegisterBody();
      const response = await request(app)
        .post(`${BASE_URL}/auth/register`)
        .send(body);

      recentResponse = response;
    }

    validateResponse(recentResponse, 'E-GENERAL.RATE_LIMIT_EXCEEDED');
    rateLimitHeadersCheck(recentResponse);
  });
});
