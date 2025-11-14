import request from 'supertest';
import createTestAccount from 'tests/helpers/auth.helper';
import { describe, expect, it } from 'vitest';

import app from '@/app';
import ErrorCodes from '@/shared/constants/error-codes';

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

    const response = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('Cookie', user.refreshTokenCookie);

    expect(response.status).toBe(
      ErrorCodes.VALIDATION.INVALID_CSRF_TOKEN.statusCode
    );
    expect(response.body.code).toBe(
      ErrorCodes.VALIDATION.INVALID_CSRF_TOKEN.code
    );
    expect(response.body.message).toBe(
      ErrorCodes.VALIDATION.INVALID_CSRF_TOKEN.message
    );
  });

  it('should accept a POST request with a valid CSRF token', async () => {
    const user = await createTestAccount();

    const csrfResponse = await request(app)
      .get('/api/v1/auth/csrf-token')
      .set('Authorization', `Bearer ${user.accessToken}`);

    const csrfToken = csrfResponse.body.csrfToken as string;
    const csrfCookie = extractCookie(
      csrfResponse.headers['set-cookie'],
      '_csrf'
    );

    const response = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('Cookie', `${user.refreshTokenCookie}; ${csrfCookie}`)
      .set('X-CSRF-Token', csrfToken);

    expect(response.status).toBe(200);
    expect(response.body.message).toBe('user logout Successfully.');
  });

  it('should reject a POST request with an invalid CSRF token', async () => {
    const user = await createTestAccount();

    const csrfResponse = await request(app)
      .get('/api/v1/auth/csrf-token')
      .set('Authorization', `Bearer ${user.accessToken}`);

    const csrfCookie = extractCookie(
      csrfResponse.headers['set-cookie'],
      '_csrf'
    );

    const response = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('Cookie', `${user.refreshTokenCookie}; ${csrfCookie}`)
      .set('X-CSRF-Token', 'invalid-token');

    expect(response.status).toBe(
      ErrorCodes.VALIDATION.INVALID_CSRF_TOKEN.statusCode
    );
    expect(response.body.code).toBe(
      ErrorCodes.VALIDATION.INVALID_CSRF_TOKEN.code
    );
    expect(response.body.message).toBe(
      ErrorCodes.VALIDATION.INVALID_CSRF_TOKEN.message
    );
  });
});
