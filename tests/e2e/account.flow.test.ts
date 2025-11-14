import request from 'supertest';
import createTestAccount, { genPassword } from 'tests/helpers/auth.helper';
import getToken from 'tests/utils/emailQueue.util';
import { describe, expect, it } from 'vitest';

import app from '@/app';
import type { SanitizedUser } from '@/modules/auth/auth.types';
import ErrorCodes from '@/shared/constants/error-codes';

describe('Test Suite for Password Reset | /account/forgot-password, /account/reset-password', () => {
  it('should send the password reset email when request is made', async () => {
    const userData = await createTestAccount();

    const res = await request(app)
      .post('/api/v1/account/forgot-password')
      .send({ email: userData.email });

    expect(res.status).toBe(200);
    expect(res.body.message).toBe(
      'If an account with that email exists, a password reset link has been sent.'
    );
    expect(res.body.code).toBe('PASSWORD_RESET_SENT');

    const token = await getToken(userData.email, 'send-password-reset-email');

    expect(token).toBeDefined();
    expect(typeof token).toBe('string');
  });

  it('should reset the password and block the old password login', async () => {
    const userData = await createTestAccount();

    await request(app)
      .post('/api/v1/account/forgot-password')
      .send({ email: userData.email });

    const token = await getToken(userData.email, 'send-password-reset-email');

    const newPassword = genPassword();

    const resResetPassword = await request(app)
      .post('/api/v1/account/reset-password')
      .send({ token, password: newPassword });

    expect(resResetPassword.status).toBe(200);
    expect(resResetPassword.body.message).toBe(
      'Your password has been reset successfully. Please log in again.'
    );

    //---------------
    // Try to login with Old Password and get an Error

    const userLoginOld = await request(app).post('/api/v1/auth/login').send({
      email: userData.email,
      password: userData.password,
    });

    expect(userLoginOld.status).toBe(
      ErrorCodes.AUTH.INVALID_PASSWORD.statusCode
    );
    expect(userLoginOld.body.message).toBe(
      ErrorCodes.AUTH.INVALID_PASSWORD.message
    );
    expect(userLoginOld.body.code).toBe(ErrorCodes.AUTH.INVALID_PASSWORD.code);
  });

  it('should allow login with new password and refresh the session tokens', async () => {
    const userData = await createTestAccount();

    await request(app)
      .post('/api/v1/account/forgot-password')
      .send({ email: userData.email });

    const token = await getToken(userData.email, 'send-password-reset-email');

    const newPassword = genPassword();

    await request(app)
      .post('/api/v1/account/reset-password')
      .send({ token, password: newPassword });

    //---------------
    // Try to login with new Password and successful login

    const userLoginNew = await request(app).post('/api/v1/auth/login').send({
      email: userData.email,
      password: newPassword,
    });
    expect(userLoginNew.status).toBe(200);
    expect(userLoginNew.body.message).toBe('User Login Successfully');
    expect(userLoginNew.body.data.tfaRequired).toBe(false);
    expect(typeof userLoginNew.body.data.accessToken).toBe('string');

    // should Reject the Old AccessToken
    const testOldAccessToken = await request(app)
      .get('/api/v1/users/me')
      .set('Accept', 'application/json')
      .set('authorization', `Bearer ${userData.accessToken}`);

    expect(testOldAccessToken.status).toBe(
      ErrorCodes.AUTH.SESSION_NOT_FOUND.statusCode
    );
    expect(testOldAccessToken.body.message).toBe(
      ErrorCodes.AUTH.SESSION_NOT_FOUND.message
    );
    expect(testOldAccessToken.body.code).toBe(
      ErrorCodes.AUTH.SESSION_NOT_FOUND.code
    );

    // should accept the New AccessToken
    const testNewAccessToken = await request(app)
      .get('/api/v1/users/me')
      .set('Accept', 'application/json')
      .set('authorization', `Bearer ${userLoginNew.body.data.accessToken}`);

    const userFetchedData: SanitizedUser = testNewAccessToken.body
      .user as SanitizedUser;
    expect(testNewAccessToken.status).toBe(200);
    expect(testNewAccessToken.body.message).toBe(
      'User data retrieved successfully'
    );
    expect(testNewAccessToken.body.user).toBeDefined();

    if (
      !userFetchedData.role ||
      !userFetchedData.name ||
      !userFetchedData.email
    ) {
      throw Error('Missing or invalid fields in userData object');
    }
  });
});
