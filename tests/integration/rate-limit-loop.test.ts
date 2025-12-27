import { afterAll, describe, expect, it } from 'vitest';

process.env.AUTH_POINT = '3';
process.env.API_POINT = '5';

import request from 'supertest';

import app from '@/app';
import { env } from '@/config/env';
import ErrorCodes from '@/shared/constants/error-codes';

const BASE_URL = env.TEST_DEFAULT_BASE_PATH;

describe('Rate Limiting on Login', () => {
  const authLimit = Number(process.env.AUTH_POINT);
  const apiLimit = Number(process.env.API_POINT);

  afterAll(() => {
    process.env.AUTH_POINT = '1000';
    process.env.API_POINT = '1000';
  });

  it(
    'should return 429 after too many requests auth Route',
    { timeout: 60000 },
    async () => {
      let lastResponse;

      for (let i = 0; i < authLimit + 1; i++) {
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
    }
  );

  it(
    'should return 429 after too many requests Other Routes',
    { timeout: 60000 },
    async () => {
      let lastResponse;

      for (let i = 0; i < apiLimit + 1; i++) {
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
    }
  );
});
