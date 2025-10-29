import emailQueue from '@/lib/queue';
import type { SanitizedUser } from '@/modules/auth/auth.types';
import ErrorCodes from '@/shared/constants/error-codes';
import request from 'supertest';
import createTestAccount, { genPassword } from 'tests/helpers/auth.helper';
import { describe, expect, it } from 'vitest';
import app from '../../src/app';

describe('Test Suite for Password Reset | /forgot-password, /reset-password', () => {
  it('should send the password reset email when request is made', async () => {
    const userData = await createTestAccount();

    const res = await request(app)
      .post('/forgot-password')
      .send({ email: userData.email });

    expect(res.status).toBe(200);
    expect(res.body.message).toBe(
      'If an account with that email exists, a password reset link has been sent.'
    );
    expect(res.body.code).toBe('PASSWORD_RESET_SENT');

    const token: string = (await emailQueue.getJobs(['waiting'])).find(
      (job) =>
        job.data.email === userData.email &&
        job.name === 'send-password-reset-email'
    )?.data.token;

    expect(token).toBeDefined();
    expect(typeof token).toBe('string');
  });

  it('should reset the password and block the old password login', async () => {
    const userData = await createTestAccount();

    await request(app).post('/forgot-password').send({ email: userData.email });

    const token: string = (await emailQueue.getJobs(['waiting'])).find(
      (job) =>
        job.data.email === userData.email &&
        job.name === 'send-password-reset-email'
    )?.data.token;

    const newPassword = genPassword();

    const resResetPassword = await request(app)
      .post('/reset-password')
      .send({ token, password: newPassword });

    console.log('\x1b[1;32m' + '='.repeat(50) + '\x1b[0m');
    console.log(resResetPassword.body);
    console.log('\x1b[1;31m' + '-'.repeat(50) + '\x1b[0m');

    expect(resResetPassword.status).toBe(200);
    expect(resResetPassword.body.message).toBe(
      'Your password has been reset successfully. Please log in again.'
    );

    //---------------
    // Try to login with Old Password and get an Error

    const userLoginOld = await request(app).post('/login').send({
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

    await request(app).post('/forgot-password').send({ email: userData.email });

    const token: string = (await emailQueue.getJobs(['waiting'])).find(
      (job) =>
        job.data.email === userData.email &&
        job.name === 'send-password-reset-email'
    )?.data.token;

    const newPassword = genPassword();

    await request(app)
      .post('/reset-password')
      .send({ token, password: newPassword });

    //---------------
    // Try to login with new Password and successful login

    const userLoginNew = await request(app).post('/login').send({
      email: userData.email,
      password: newPassword,
    });
    expect(userLoginNew.status).toBe(200);
    expect(userLoginNew.body.message).toBe('User Login Successfully');
    expect(userLoginNew.body.data.tfaRequired).toBe(false);
    expect(typeof userLoginNew.body.data.accessToken).toBe('string');

    // should Reject the Old AccessToken
    const testOldAccessToken = await request(app)
      .get('/me')
      .set('Accept', 'application/json')
      .set('authorization', `Bearer ${userData.accessToken}`);

    console.log('\x1b[1;32m' + '='.repeat(50) + '\x1b[0m');
    console.log(testOldAccessToken.body);
    console.log('\x1b[1;31m' + '-'.repeat(50) + '\x1b[0m');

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
      .get('/me')
      .set('Accept', 'application/json')
      .set('authorization', `Bearer ${userLoginNew.body.data.accessToken}`);

    const userFetchedData: SanitizedUser = testNewAccessToken.body.user;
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
