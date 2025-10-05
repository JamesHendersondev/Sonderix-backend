import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../src/app';
import type { SanitizedUser } from '@/modules/auth/auth.types';
import getAuthAgent, { genPassword } from 'tests/helpers/auth.helper';
import ErrorCodes from '@/shared/constants/error-codes';
import jwt from 'jsonwebtoken';
import { DecodedUserPayload } from '@/@types/express';
import { env } from '@/config/env';
import emailQueue from '@/lib/queue';

describe('Test Suite for Password Reset | /forgot-password, /reset-password', () => {
  it('should complete the full password reset flow successfully', async () => {
    // Create the user and send Password Reset Req

    const userData = await getAuthAgent();

    const res = await request(app)
      .post('/forgot-password')
      .send({ email: userData.body.email });

    expect(res.status).toBe(200);
    expect(res.body.message).toBe(
      'If an account with that email exists, a password reset link has been sent.'
    );
    expect(res.body.code).toBe('PASSWORD_RESET_SENT');

    //---------------
    // reset the Password

    const token: string = (await emailQueue.getJobs(['waiting'])).find(
      (job) =>
        job.data.email === userData.body.email &&
        job.name === 'send-password-reset-email'
    )?.data.token;

    const newPassword = genPassword();

    const resResetPassword = await request(app)
      .post('/reset-password')
      .send({ token, password: newPassword });

    expect(resResetPassword.status).toBe(200);
    expect(resResetPassword.body.message).toBe(
      'Your password has been reset successfully. Please log in again.'
    );

    //---------------
    // Try to login with Old Password and get an Error

    const userLoginOld = await request(app).post('/login').send(userData.body);

    expect(userLoginOld.status).toBe(
      ErrorCodes.AUTH.INVALID_PASSWORD.statusCode
    );
    expect(userLoginOld.body.message).toBe(
      ErrorCodes.AUTH.INVALID_PASSWORD.message
    );
    expect(userLoginOld.body.code).toBe(ErrorCodes.AUTH.INVALID_PASSWORD.code);

    //---------------
    // Try to login with new Password and successful login

    const userLoginNew = await request(app).post('/login').send({
      email: userData.body.email,
      password: newPassword,
    });
    expect(userLoginNew.status).toBe(200);
    expect(userLoginNew.body.message).toBe('User Login Successfully');
    expect(userLoginNew.body.data.tfaRequired).toBe(false);
    expect(typeof userLoginNew.body.data.accessToken).toBe('string');
  });
});
