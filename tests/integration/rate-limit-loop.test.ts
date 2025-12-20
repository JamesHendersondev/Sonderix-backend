import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import app from '@/app';
import { env } from '@/config/env';
import ErrorCodes from '@/shared/constants/error-codes';

const BASE_URL = env.TEST_DEFAULT_BASE_PATH;

describe('Rate Limiting on Login', () => {
  beforeAll(() => {
    process.env.AUTH_POINT = String(3);
    process.env.API_POINT = String(5);
  });
  afterAll(() => {
    process.env.AUTH_POINT = undefined;
    process.env.API_POINT = undefined;
  });
  it('should return 429 after too many requests auth Route', async () => {
    const MAX_REQUESTS = 3;
    let lastResponse;

    for (let i = 0; i < MAX_REQUESTS + 1; i++) {
      lastResponse = await request(app).post(`${BASE_URL}/auth/sessions`);
    }

    expect(lastResponse?.status).toBe(
      ErrorCodes.GENERAL.AUTH_LIMIT_EXCEEDED.statusCode
    );
    expect(lastResponse?.body.message).toBe(
      ErrorCodes.GENERAL.AUTH_LIMIT_EXCEEDED.message
    );
    expect(lastResponse?.body.code).toBe(
      ErrorCodes.GENERAL.AUTH_LIMIT_EXCEEDED.code
    );
  });
  it('should return 429 after too many requests Other Routes', async () => {
    const MAX_REQUESTS = 5;
    let lastResponse;

    for (let i = 0; i < MAX_REQUESTS + 1; i++) {
      lastResponse = await request(app).get(`${BASE_URL}/users/me`);
    }

    expect(lastResponse?.status).toBe(
      ErrorCodes.GENERAL.API_LIMIT_EXCEEDED.statusCode
    );
    expect(lastResponse?.body.message).toBe(
      ErrorCodes.GENERAL.API_LIMIT_EXCEEDED.message
    );
    expect(lastResponse?.body.code).toBe(
      ErrorCodes.GENERAL.API_LIMIT_EXCEEDED.code
    );
  });
});
