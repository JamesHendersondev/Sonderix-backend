import request from 'supertest';
import createTestAccount, { genPassword } from 'tests/helpers/auth.helper';
import getToken from 'tests/utils/emailQueue.utils';
import { describe, expect, it } from 'vitest';

import app from '@/app';

const BASE_URL = env.TEST_DEFAULT_BASE_PATH;

import { env } from '@/config/env';

import validateResponse from '../utils/responseValidate';

describe('Test Suite for Password Reset | account.forgotPassword, account.resetPassword', () => {
  it('should send the password reset email when request is made', async () => {
    const userData = await createTestAccount();

    const res = await request(app)
      .post(`${BASE_URL}/account/forgot-password`)
      .send({
        email: userData.email,
      });

    validateResponse(res, 'S-ACCOUNT.PASSWORD_RESET_REQUESTED');

    const token = await getToken(userData.email, 'send-password-reset-email');

    expect(token).toBeDefined();
    expect(typeof token).toBe('string');
  });

  it('should reset the password and block the old password login', async () => {
    const userData = await createTestAccount();

    const req = await request(app)
      .post(`${BASE_URL}/account/forgot-password`)
      .send({
        email: userData.email,
      });

    validateResponse(req, 'S-ACCOUNT.PASSWORD_RESET_REQUESTED');

    const token = await getToken(userData.email, 'send-password-reset-email');

    const newPassword = genPassword();

    const resResetPassword = await request(app)
      .post(`${BASE_URL}/account/reset-password`)
      .send({
        token,
        password: newPassword,
      });

    console.log(
      '\x1b[1;32m' + '='.repeat(process.stdout.columns || 80) + '\x1b[0m'
    );
    console.log(resResetPassword.body);
    console.log(
      '\x1b[1;31m' + '-'.repeat(process.stdout.columns || 80) + '\x1b[0m'
    );

    validateResponse(resResetPassword, 'S-ACCOUNT.PASSWORD_RESET_COMPLETED');

    //---------------
    // Try to login with Old Password and get an Error

    const userLoginOld = await request(app)
      .post(`${BASE_URL}/auth/login`)
      .send({
        email: userData.email,
        password: userData.password,
      });

    validateResponse(userLoginOld, 'E-AUTH.INVALID_PASSWORD');
  });

  it('should allow login with new password and refresh the session tokens', async () => {
    const userData = await createTestAccount();

    await request(app)
      .post(`${BASE_URL}/account/forgot-password`)
      .send({ email: userData.email });

    const token = await getToken(userData.email, 'send-password-reset-email');

    const newPassword = genPassword();

    await request(app).post(`${BASE_URL}/account/reset-password`).send({
      token,
      password: newPassword,
    });

    //---------------
    // Try to login with new Password and successful login

    const userLoginNew = await request(app)
      .post(`${BASE_URL}/auth/login`)
      .send({
        email: userData.email,
        password: newPassword,
      });
    validateResponse(userLoginNew, 'S-AUTH.LOGIN_SUCCESS');

    // should Reject the Old AccessToken
    const testOldAccessToken = await request(app)
      .get(`${BASE_URL}/users/me`)
      .set('Authorization', `Bearer ${userData.accessToken}`);

    validateResponse(testOldAccessToken, 'E-AUTH.SESSION_NOT_FOUND');

    // should accept the New AccessToken
    const testNewAccessToken = await request(app)
      .get(`${BASE_URL}/users/me`)
      .set(
        'Authorization',
        `Bearer ${userLoginNew.body.data.accessToken as string}`
      );

    validateResponse(testNewAccessToken, 'S-USERS.PROFILE_FETCHED');
  });
});
