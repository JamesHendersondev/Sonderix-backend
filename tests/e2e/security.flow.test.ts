import request from 'supertest';
import createTestAccount from 'tests/helpers/auth.helper';
import { describe, it } from 'vitest';

import app from '@/app';

const BASE_URL = env.TEST_DEFAULT_BASE_PATH;

import validateResponse from '@tests/utils/responseValidate';

import { env } from '@/config/env';

const extractCookie = (
  cookiesInput: string | string[] | undefined,
  name: string
) => {
  if (!cookiesInput) {
    throw new Error(`Expected ${name} cookie to be set`);
  }

  const cookies = Array.isArray(cookiesInput) ? cookiesInput : [cookiesInput];

  const cookie = cookies.find((value) => value.startsWith(`${name}=`));
  if (!cookie) {
    throw new Error(`Expected ${name} cookie to be set`);
  }
  return cookie.split(';')[0];
};

describe('CSRF protection flow', () => {
  it('should reject a POST request without a CSRF token', async () => {
    const user = await createTestAccount();

    const res = await request(app)
      .post(`${BASE_URL}/auth/logout`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('Cookie', user.refreshTokenCookie);

    validateResponse(res, 'E-VALIDATION.INVALID_CSRF_TOKEN');
  });

  it('should accept a POST request with a valid CSRF token', async () => {
    const user = await createTestAccount();

    const csrfResponse = await request(app)
      .get(`${BASE_URL}/auth/csrf-token`)
      .set('Authorization', `Bearer ${user.accessToken}`);

    validateResponse(csrfResponse, 'S-AUTH.CSRF_TOKEN_GENERATED');

    const csrfToken = csrfResponse.body.data.csrfToken as string;
    const csrfCookie = extractCookie(
      csrfResponse.headers['set-cookie'],
      '_csrf'
    );

    const response = await request(app)
      .post(`${BASE_URL}/auth/logout`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('Cookie', `${user.refreshTokenCookie}; ${csrfCookie}`)
      .set('X-CSRF-Token', csrfToken);

    validateResponse(response, 'S-AUTH.LOGOUT_SUCCESS');
  });

  it('should reject a POST request with an invalid CSRF token', async () => {
    const user = await createTestAccount();

    const csrfResponse = await request(app)
      .get(`${BASE_URL}/auth/csrf-token`)
      .set('Authorization', `Bearer ${user.accessToken}`);

    validateResponse(csrfResponse, 'S-AUTH.CSRF_TOKEN_GENERATED');

    const csrfCookie = extractCookie(
      csrfResponse.headers['set-cookie'],
      '_csrf'
    );

    const res = await request(app)
      .post(`${BASE_URL}/auth/logout`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('Cookie', `${user.refreshTokenCookie}; ${csrfCookie}`)
      .set('X-CSRF-Token', 'invalid-token');

    validateResponse(res, 'E-VALIDATION.INVALID_CSRF_TOKEN');
  });
});
