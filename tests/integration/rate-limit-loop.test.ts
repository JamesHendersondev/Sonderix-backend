import type { Response } from 'supertest';
import request from 'supertest';
import createTestAccount from 'tests/helpers/auth.helper';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import app from '@/app';
import { env } from '@/config/env';
import ErrorCodes from '@/shared/constants/error-codes';

const originalGlobalPoint = process.env.GLOBAL_POINT;
const originalAuthPoint = process.env.AUTH_POINT;
const originalIdentityPoint = process.env.IDENTITY_POINT;
const originalSensitivePoint = process.env.SENSITIVE_POINT;

const BASE_URL = env.TEST_DEFAULT_BASE_PATH;

describe('Rate Limiting', () => {
  beforeAll(() => {
    process.env.GLOBAL_POINT = '6';
    process.env.AUTH_POINT = '5';
    process.env.IDENTITY_POINT = '4';
    process.env.SENSITIVE_POINT = '3';
  });
  afterAll(() => {
    process.env.GLOBAL_POINT = originalGlobalPoint;
    process.env.AUTH_POINT = originalAuthPoint;
    process.env.IDENTITY_POINT = originalIdentityPoint;
    process.env.SENSITIVE_POINT = originalSensitivePoint;
  });

  it('should return 429 after too many requests on GLOBAL route', async () => {
    let recentResponse: Response = {} as Response;

    for (let i = 0; i <= 6; i++) {
      const response = await request(app).get(`${BASE_URL}/health`);
      recentResponse = response;
    }

    expect(recentResponse.status).toBe(
      ErrorCodes.GENERAL.RATE_LIMIT_EXCEEDED.statusCode
    );
    expect(recentResponse.body.message).toBe(
      ErrorCodes.GENERAL.RATE_LIMIT_EXCEEDED.message
    );
    expect(recentResponse.body.code).toBe(
      ErrorCodes.GENERAL.RATE_LIMIT_EXCEEDED.code
    );
    expect(recentResponse.headers['ratelimit-limit']).toBeDefined();
    expect(recentResponse.headers['ratelimit-remaining']).toBe('0');
    expect(recentResponse.headers['retry-after']).toBeDefined();
  });

  it('should return 429 after too many requests on Auth route', async () => {
    let recentResponse: Response = {} as Response;

    for (let i = 0; i <= 5; i++) {
      const response = await request(app)
        .post(`${BASE_URL}/auth/register`)
        .send({
          email: 'testuser@example.com',
          password: 'MySecurePass123!',
          name: 'John',
        });
      recentResponse = response;
    }

    expect(recentResponse.status).toBe(
      ErrorCodes.GENERAL.RATE_LIMIT_EXCEEDED.statusCode
    );
    expect(recentResponse.body.message).toBe(
      ErrorCodes.GENERAL.RATE_LIMIT_EXCEEDED.message
    );
    expect(recentResponse.body.code).toBe(
      ErrorCodes.GENERAL.RATE_LIMIT_EXCEEDED.code
    );
    expect(recentResponse.headers['ratelimit-limit']).toBeDefined();
    expect(recentResponse.headers['ratelimit-remaining']).toBe('0');
    expect(recentResponse.headers['retry-after']).toBeDefined();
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

    expect(recentResponse.status).toBe(
      ErrorCodes.GENERAL.RATE_LIMIT_EXCEEDED.statusCode
    );
    expect(recentResponse.body.message).toBe(
      ErrorCodes.GENERAL.RATE_LIMIT_EXCEEDED.message
    );
    expect(recentResponse.body.code).toBe(
      ErrorCodes.GENERAL.RATE_LIMIT_EXCEEDED.code
    );
    expect(recentResponse.headers['ratelimit-limit']).toBeDefined();
    expect(recentResponse.headers['ratelimit-remaining']).toBe('0');
    expect(recentResponse.headers['retry-after']).toBeDefined();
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

    expect(recentResponse.status).toBe(
      ErrorCodes.GENERAL.RATE_LIMIT_EXCEEDED.statusCode
    );
    expect(recentResponse.body.message).toBe(
      ErrorCodes.GENERAL.RATE_LIMIT_EXCEEDED.message
    );
    expect(recentResponse.body.code).toBe(
      ErrorCodes.GENERAL.RATE_LIMIT_EXCEEDED.code
    );
    expect(recentResponse.headers['ratelimit-limit']).toBeDefined();
    expect(recentResponse.headers['ratelimit-remaining']).toBe('0');
    expect(recentResponse.headers['retry-after']).toBeDefined();
  });
});
