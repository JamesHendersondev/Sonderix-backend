import createTestAccount from 'tests/helpers/auth.helper';
import { describe, expect, it } from 'vitest';

import ErrorCodes from '@/shared/constants/error-codes';

import validateResponse from '../utils/responseValidate';
import request from '../utils/Wrapper/request';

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

    const response = await request('auth.logout')
      .set('Authorization', user.accessToken)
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

    const csrfResponse = await request('auth.csrfToken').set(
      'Authorization',
      user.accessToken
    );

    validateResponse(csrfResponse, 'S-AUTH.CSRF_TOKEN_GENERATED');

    const csrfToken = csrfResponse.body.data.csrfToken as string;
    const csrfCookie = extractCookie(
      csrfResponse.headers['set-cookie'],
      '_csrf'
    );

    const response = await request('auth.logout')
      .set('Authorization', user.accessToken)
      .set('Cookie', `${user.refreshTokenCookie}; ${csrfCookie}`)
      .set('X-CSRF-Token', csrfToken);

    expect(response.status).toBe(200);
    validateResponse(response, 'S-AUTH.LOGOUT_SUCCESS');
  });

  it('should reject a POST request with an invalid CSRF token', async () => {
    const user = await createTestAccount();

    const csrfResponse = await request('auth.csrfToken').set(
      'Authorization',
      user.accessToken
    );

    validateResponse(csrfResponse, 'S-AUTH.CSRF_TOKEN_GENERATED');

    const csrfCookie = extractCookie(
      csrfResponse.headers['set-cookie'],
      '_csrf'
    );

    const response = await request('auth.logout')
      .set('Authorization', user.accessToken)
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
