import { authenticator } from 'otplib';
import request from 'supertest';
import createTestAccount from 'tests/helpers/auth.helper';
import { describe, expect, it } from 'vitest';

import app from '@/app';

const BASE_URL = env.TEST_DEFAULT_BASE_PATH;

import validateResponse from '@tests/utils/responseValidate';

import { env } from '@/config/env';

describe('Test Suite for 2FA Setup', () => {
  it('should successfully set up TOTP for a user', async () => {
    const userData = await createTestAccount();
    const cookieHeader = `${userData.refreshTokenCookie}; ${userData.csrfCookie}`;
    const res = await request(app)
      .post(`${BASE_URL}/tfa/setup`)
      .set('Authorization', `Bearer ${userData.accessToken}`)
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', userData.csrfToken);
    validateResponse(res, 'S-TFA.SETUP_INITIATED');
  });
  it('should successfully enable TOTP for a user', async () => {
    const userData = await createTestAccount();
    const cookieHeader = `${userData.refreshTokenCookie}; ${userData.csrfCookie}`;
    const res = await request(app)
      .post(`${BASE_URL}/tfa/setup`)
      .set('Authorization', `Bearer ${userData.accessToken}`)
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', userData.csrfToken);

    validateResponse(res, 'S-TFA.SETUP_INITIATED');

    //--

    const secret = res.body.data.manualEntryCode as string;
    const token = authenticator.generate(secret);

    const res_2 = await request(app)
      .post(`${BASE_URL}/tfa/enable`)
      .set('Authorization', `Bearer ${userData.accessToken}`)
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', userData.csrfToken)
      .send({
        token: token,
      });

    validateResponse(res_2, 'S-TFA.SETUP_COMPLETED');
    expect(Array.isArray(res_2.body.data.recoveryCodes)).toBe(true);
  });
  it('should sendError Duplicate set up TOTP for a same user', async () => {
    const userData = await createTestAccount();
    const cookieHeader = `${userData.refreshTokenCookie}; ${userData.csrfCookie}`;
    const res = await request(app)
      .post(`${BASE_URL}/tfa/setup`)
      .set('Authorization', `Bearer ${userData.accessToken}`)
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', userData.csrfToken);

    const res_2 = await request(app)
      .post(`${BASE_URL}/tfa/setup`)
      .set('Authorization', `Bearer ${userData.accessToken}`)
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', userData.csrfToken);
    validateResponse(res, 'S-TFA.SETUP_INITIATED');
    validateResponse(res_2, 'E-AUTH.AUTHENTICATOR_ALREADY_EXISTS');

    const secret = res.body.data.manualEntryCode as string;
    const token = authenticator.generate(secret);

    const res_3 = await request(app)
      .post(`${BASE_URL}/tfa/enable`)
      .set('Authorization', `Bearer ${userData.accessToken}`)
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', userData.csrfToken)
      .send({
        token: token,
      });

    const res_4 = await request(app)
      .post(`${BASE_URL}/tfa/enable`)
      .set('Authorization', `Bearer ${userData.accessToken}`)
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', userData.csrfToken)
      .send({
        token: token,
      });

    validateResponse(res_3, 'S-TFA.SETUP_COMPLETED');
    expect(Array.isArray(res_3.body.data.recoveryCodes)).toBe(true);
    validateResponse(res_4, 'E-AUTH.TFA_ALREADY_ENABLED');
  });
});
