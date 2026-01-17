import { faker } from '@faker-js/faker';
import jwt from 'jsonwebtoken';
import { authenticator } from 'otplib';
import type { Response } from 'supertest';
import request from 'supertest';
import getToken from 'tests/utils/emailQueue.utils';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import app from '@/app';

const BASE_URL = env.TEST_DEFAULT_BASE_PATH;

import createTestAccount, {
  genPassword,
  getCsrfToken,
  loginUser,
  makeRegisterBody,
} from '@tests/helpers/auth.helper';
import {
  expireEmailVerificationTokens,
  findUserSession,
  upsertUserAuthenticator,
} from '@tests/utils/database.utils';
import validateResponse from '@tests/utils/responseValidate';
import { subMinutes } from 'date-fns';

import { env } from '@/config/env';
import prisma from '@/lib/prisma';
import redis from '@/lib/redis';

beforeAll(() => {
  vi.stubEnv('AUTH_POINT', '100');
  vi.stubEnv('GLOBAL_POINT', '100');
});

afterAll(() => {
  vi.unstubAllEnvs();
});

// ... [Rest of file]

describe('Auth registration | POST /register', () => {
  it('should register a new user successfully with valid data', async () => {
    const body = makeRegisterBody();
    const res = await request(app).post(`${BASE_URL}/auth/register`).send(body);
    validateResponse(res, 'S-AUTH.REGISTER');
  });

  it('should return 409 Conflict when email is already taken', async () => {
    const body = makeRegisterBody();
    const res = await request(app).post(`${BASE_URL}/auth/register`).send(body);

    validateResponse(res, 'S-AUTH.REGISTER');

    const res_2 = await request(app)
      .post(`${BASE_URL}/auth/register`)
      .send(body);

    validateResponse(res_2, 'E-USER.USER_ALREADY_EXISTS');
  });

  it('should return 400 Bad Request for invalid email', async () => {
    const body = makeRegisterBody();
    const res = await request(app).post(`${BASE_URL}/auth/register`).send({
      email: 'test',
      password: body.password,
      name: body.name,
    });
    validateResponse(res, 'E-VALIDATION.VALIDATION_ERROR', {
      message: 'Validation error: Invalid email address',
    });
  });
});

// ----------------------------------------------------------

describe('Auth Verification | GET /verify-email', () => {
  it("should verify a user's email with a valid token", async () => {
    const body = makeRegisterBody();
    const res = await request(app).post(`${BASE_URL}/auth/register`).send(body);

    validateResponse(res, 'S-AUTH.REGISTER');

    const token = await getToken(body.email, 'send-verification-email');

    const verifyEmailAddress = await request(app)
      .get(`${BASE_URL}/auth/verify-email`)
      .query({
        token,
      });

    validateResponse(verifyEmailAddress, 'S-AUTH.EMAIL_VERIFIED');
  });

  it('should return an error for a used token', async () => {
    const body = makeRegisterBody();
    const res = await request(app).post(`${BASE_URL}/auth/register`).send(body);

    validateResponse(res, 'S-AUTH.REGISTER');

    const token = await getToken(body.email, 'send-verification-email');

    const res_2 = await request(app)
      .get(`${BASE_URL}/auth/verify-email`)
      .query({
        token,
      });

    validateResponse(res_2, 'S-AUTH.EMAIL_VERIFIED');

    const res_3 = await request(app)
      .get(`${BASE_URL}/auth/verify-email`)
      .query({
        token,
      });

    validateResponse(res_3, 'E-AUTH.INVALID_VERIFICATION_TOKEN');
  });

  it('should return an error for an invalid token', async () => {
    const res = await request(app).get(`${BASE_URL}/auth/verify-email`).query({
      token: 'qZwCplRNK1E-8oMqP4V75GcWjpmJmcTsGidSFWE3wZk',
    });

    validateResponse(res, 'E-AUTH.INVALID_VERIFICATION_TOKEN');
  });

  it('should return an error for a expired token', async () => {
    const body = makeRegisterBody();
    const res = await request(app).post(`${BASE_URL}/auth/register`).send(body);

    validateResponse(res, 'S-AUTH.REGISTER');

    const token = await getToken(body.email, 'send-verification-email');

    await expireEmailVerificationTokens(body.email);

    const res_2 = await request(app)
      .get(`${BASE_URL}/auth/verify-email`)
      .query({
        token,
      });

    validateResponse(res_2, 'E-AUTH.VERIFICATION_TOKEN_EXPIRED');
  });
});

// ----------------------------------------------------------

describe('Auth Login | POST /auth/login', () => {
  it('should fail if user is not verified', async () => {
    const body = makeRegisterBody();

    const res = await request(app).post(`${BASE_URL}/auth/register`).send(body);

    validateResponse(res, 'S-AUTH.REGISTER');

    const res_2 = await loginUser(body);

    validateResponse(res_2, 'E-AUTH.EMAIL_NOT_VERIFIED');
  });

  it('should log in a verified user and return a JWT', async () => {
    const body = makeRegisterBody();
    const res = await request(app).post(`${BASE_URL}/auth/register`).send(body);

    validateResponse(res, 'S-AUTH.REGISTER');

    const token = await getToken(body.email, 'send-verification-email');

    await request(app).get(`${BASE_URL}/auth/verify-email`).query({ token });

    const res_2 = await loginUser(body);

    validateResponse(res_2, 'S-AUTH.LOGIN_SUCCESS');
  });

  it('should return a 2FA challenge for a user with 2FA enabled', async () => {
    const body = makeRegisterBody();
    const res = await request(app).post(`${BASE_URL}/auth/register`).send(body);

    validateResponse(res, 'S-AUTH.REGISTER');

    const token = await getToken(body.email, 'send-verification-email');

    const res_2 = await request(app)
      .get(`${BASE_URL}/auth/verify-email`)
      .query({ token });

    validateResponse(res_2, 'S-AUTH.EMAIL_VERIFIED');

    await upsertUserAuthenticator(body.email, 'test123', 'test123');

    await request(app).get(`${BASE_URL}/auth/verify-email`).query({ token });

    const res_3 = await loginUser(body);

    validateResponse(res_3, 'S-AUTH.LOGIN_TFA_REQUIRED');
  });
});

describe('Resend Verification | POST /auth/resend-verification', () => {
  it('should resend the verification email for an unverified user', async () => {
    const body = makeRegisterBody();

    const res = await request(app).post(`${BASE_URL}/auth/register`).send(body);

    validateResponse(res, 'S-AUTH.REGISTER');

    const tokensBefore = await getToken(
      body.email,
      'send-verification-email',
      true
    );

    expect(tokensBefore).not.toBeUndefined();
    expect(tokensBefore?.length).toBe(1);

    const res_2 = await request(app)
      .post(`${BASE_URL}/auth/resend-verification`)
      .send({
        email: body.email,
        type: 'emailVerification',
      });

    validateResponse(res_2, 'S-AUTH.EMAIL_VERIFICATION_RESENT');

    const tokensAfter = await getToken(
      body.email,
      'send-verification-email',
      true
    );

    expect(tokensAfter).not.toBeUndefined();
    expect(tokensAfter?.length).toBe(2);
  });

  it('should return 409 Conflict if the user is already verified', async () => {
    const body = makeRegisterBody();

    const res = await request(app).post(`${BASE_URL}/auth/register`).send(body);

    validateResponse(res, 'S-AUTH.REGISTER');

    const token = await getToken(body.email, 'send-verification-email');

    const verifyEmailAddress = await request(app)
      .get(`${BASE_URL}/auth/verify-email`)
      .query({
        token,
      });

    validateResponse(verifyEmailAddress, 'S-AUTH.EMAIL_VERIFIED');

    const resendEmail = await request(app)
      .post(`${BASE_URL}/auth/resend-verification`)
      .send({
        email: body.email,
        type: 'emailVerification',
      });

    validateResponse(resendEmail, 'E-AUTH.EMAIL_ALREADY_VERIFIED');
  });

  it('should return 404 Saying User Not Found', async () => {
    const res = await request(app)
      .post(`${BASE_URL}/auth/resend-verification`)
      .send({
        email: faker.internet.email(),
        type: 'emailVerification',
      });

    validateResponse(res, 'E-USER.USER_NOT_FOUND');
  });
});

describe('Session', () => {
  it('List and Identify Current Session', async () => {
    const user = await createTestAccount();

    const res = await loginUser({
      email: user.email,
      password: user.password,
    });

    validateResponse(res, 'S-AUTH.LOGIN_SUCCESS');

    const res_2 = await request(app)
      .get(`${BASE_URL}/auth/sessions`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie);

    const decodeJwt = jwt.decode(user.accessToken) as jwt.JwtPayload & {
      sid: string;
    };

    validateResponse(res_2, 'S-AUTH.SESSIONS_LISTED');

    expect(res_2.body.data.sessions.length).toBe(2);
    expect(
      res_2.body.data.sessions.filter(
        (s: { isCurrent: boolean }) => s.isCurrent
      )[0].id
    ).toEqual(decodeJwt.sid);
  });

  it('Verify a user can revoke one of their other sessions.', async () => {
    const user = await createTestAccount();

    const res = await loginUser({
      email: user.email,
      password: user.password,
    });

    validateResponse(res, 'S-AUTH.LOGIN_SUCCESS');

    const { id } = await findUserSession(user.email);

    const sessionDel = await request(app)
      .delete(`${BASE_URL}/auth/sessions/${id}`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie);

    validateResponse(sessionDel, 'S-AUTH.SESSION_REVOKED');

    const session = await request(app)
      .get(`${BASE_URL}/auth/sessions`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie);

    const decodeJwt = jwt.decode(user.accessToken) as jwt.JwtPayload & {
      sid: string;
    };

    validateResponse(session, 'S-AUTH.SESSIONS_LISTED');

    expect(session.body.data.sessions.length).toBe(1);
    expect(
      session.body.data.sessions.filter(
        (s: { isCurrent: boolean }) => s.isCurrent
      )[0].id
    ).toEqual(decodeJwt.sid);
  });

  it('Verify the "panic button" functionality.', async () => {
    const user = await createTestAccount();

    const res = await loginUser({
      email: user.email,
      password: user.password,
    });

    validateResponse(res, 'S-AUTH.LOGIN_SUCCESS');

    const res_2 = await loginUser({
      email: user.email,
      password: user.password,
    });

    validateResponse(res_2, 'S-AUTH.LOGIN_SUCCESS');

    const sessionsDel = await request(app)
      .post(`${BASE_URL}/auth/sessions/others`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie);

    validateResponse(sessionsDel, 'S-AUTH.OTHER_SESSIONS_REVOKED');

    const session = await request(app)
      .get(`${BASE_URL}/auth/sessions`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie);

    validateResponse(session, 'S-AUTH.SESSIONS_LISTED');

    const decodeJwt = jwt.decode(user.accessToken) as jwt.JwtPayload & {
      sid: string;
    };

    expect(session.body.data.sessions.length).toBe(1);
    expect(
      session.body.data.sessions.filter(
        (s: { isCurrent: boolean }) => s.isCurrent
      )[0].id
    ).toEqual(decodeJwt.sid);
  });

  it('Verify the "Refreshing" Refresh Token (Rotation) functionality.', async () => {
    const user = await createTestAccount();

    const res = await request(app)
      .post(`${BASE_URL}/auth/refresh`)
      .set('Cookie', `${user.refreshTokenCookie}; ${user.csrfCookie}`)
      .set('X-CSRF-Token', user.accessToken);

    validateResponse(res, 'S-AUTH.SESSION_REFRESHED');
  });

  it('Verify the "Refreshing" Refresh Token Error.', async () => {
    const user = await createTestAccount();

    const res = await request(app)
      .post(`${BASE_URL}/auth/refresh`)
      .set('Cookie', user.csrfCookie)
      .set('X-CSRF-Token', user.accessToken);

    validateResponse(res, 'E-AUTH.REFRESH_TOKEN_NOT_FOUND');
  });

  it('Verify the "Refreshing" Refresh Token Error by sending Invalid Refresh Token', async () => {
    const user = await createTestAccount();

    const res = await request(app)
      .post(`${BASE_URL}/auth/refresh`)
      .set(
        'Cookie',
        `refresh_token=4JqroV_RupQ_2NMWKg532Vpia5xvqjPMEVbhw9TaDqw; ${user.csrfCookie}`
      )
      .set('X-CSRF-Token', user.accessToken);

    validateResponse(res, 'E-AUTH.SESSION_NOT_FOUND');
  });

  it('verify 2fa', async () => {
    const user = await createTestAccount();

    const cookieHeader = `${user.refreshTokenCookie}; ${user.csrfCookie}`;

    const res = await request(app)
      .post(`${BASE_URL}/tfa/setup`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', user.csrfToken);

    validateResponse(res, 'S-TFA.SETUP_INITIATED');

    //--

    const secret = res.body.data.manualEntryCode as string;
    const token = authenticator.generate(secret);

    const res_2 = await request(app)
      .post(`${BASE_URL}/tfa/enable`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', user.csrfToken)
      .send({
        token: token,
      });

    validateResponse(res_2, 'S-TFA.SETUP_COMPLETED');

    // --

    const res_3 = await loginUser({
      email: user.email,
      password: user.password,
    });

    validateResponse(res_3, 'S-AUTH.LOGIN_TFA_REQUIRED');

    const token_2 = authenticator.generate(secret);

    const csrfRes = await getCsrfToken(
      res_3.body.data.challengeToken as string
    );

    const verify2Fa = await request(app)
      .post(`${BASE_URL}/auth/verify-2fa`)
      .set('Cookie', csrfRes.csrfCookie)
      .set('X-CSRF-Token', csrfRes.csrfToken)
      .send({
        challengeToken: res_3.body.data.challengeToken as string,
        tfaCode: token_2,
      });

    validateResponse(verify2Fa, 'S-AUTH.TFA_VERIFIED');
  });
});

describe('validating Account security system', () => {
  it('Checking And Validating Account Locking', async () => {
    const user = await createTestAccount();

    let recentResponse: Response = {} as Response;

    // Run 4 times. Max login is 5.
    for (let i = 0; i < 4; i++) {
      const res = await loginUser({
        email: user.email,
        password: makeRegisterBody().password,
      });
      recentResponse = res;
    }

    // Attempt 5 triggers the lock.
    const resLocked = await loginUser({
      email: user.email,
      password: makeRegisterBody().password,
    });

    validateResponse(recentResponse, 'E-AUTH.INVALID_PASSWORD');
    validateResponse(resLocked, 'E-AUTH.TEMPORARY_LOCK');
  });

  it('should return a account full Locked Error', async () => {
    const user = await createTestAccount();

    // Trigger Temp Lock (5 failures)
    for (let i = 0; i < 5; i++) {
      await loginUser({
        email: user.email,
        password: makeRegisterBody().password,
      });
    }

    // Fast-forward time to expire the temporary lock
    await prisma.user.update({
      where: { email: user.email },
      data: { statusChangeTime: subMinutes(new Date(), 20) },
    });
    // Invalidate cache manually since we bypassed repo
    await redis.del(`user:email:${user.email}`);
    await redis.del(`user:id:${user.id}`);

    // Next failure triggers Full Lock (failedLoginTry increments to 2)
    const res = await loginUser({
      email: user.email,
      password: makeRegisterBody().password,
    });

    validateResponse(res, 'E-AUTH.FULL_VERIFICATION_REQUIRED');
  });

  it('Restoring Full Locked Account that does not have TOTP with resending Token', async () => {
    const user = await createTestAccount();

    // Trigger Temp Lock
    for (let i = 0; i < 5; i++) {
      await loginUser({
        email: user.email,
        password: makeRegisterBody().password,
      });
    }

    // Expire Temp Lock
    await prisma.user.update({
      where: { email: user.email },
      data: { statusChangeTime: subMinutes(new Date(), 20) },
    });
    await redis.del(`user:email:${user.email}`);
    await redis.del(`user:id:${user.id}`);

    // Trigger Full Lock
    const resLocked = await loginUser({
      email: user.email,
      password: makeRegisterBody().password,
    });

    validateResponse(resLocked, 'E-AUTH.FULL_VERIFICATION_REQUIRED');

    const oldToken = await getToken(user.email, 'Adaptive-Email-Verification');

    // Resend Verification
    const resendToken = await request(app)
      .post(`${BASE_URL}/auth/resend-verification`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie)
      .send({
        email: user.email,
        type: 'AdaptiveEmailVerification',
      });

    validateResponse(resendToken, 'S-AUTH.ACCOUNT_LOCK_STATUS_CHECK');

    const token = await getToken(
      user.email,
      'Adaptive-Email-Verification',
      false,
      oldToken
    );

    if (oldToken === token) {
      throw new Error('Both Tokens are Same.');
    }

    // Verify Email
    const res = await request(app).get(`${BASE_URL}/auth/verify-email`).query({
      token,
    });

    validateResponse(res, 'S-AUTH.PASSWORD_RESET_REQUIRED');

    const csrfRes = await getCsrfToken(
      res.body.data.passwordResetAccessToken as string
    );

    const password = genPassword();

    // Reset Password
    const resetPassword = await request(app)
      .post(`${BASE_URL}/account/reset-password`)
      .set('Authorization', `Bearer ${res.body.data.passwordResetAccessToken}`)
      .set('X-CSRF-Token', csrfRes.csrfToken)
      .set('Cookie', csrfRes.csrfCookie)
      .send({
        password,
      });

    validateResponse(resetPassword, 'S-ACCOUNT.PASSWORD_RESET_COMPLETED');

    // Login with new password
    const resLogin = await loginUser({
      email: user.email,
      password,
    });

    validateResponse(resLogin, 'S-AUTH.LOGIN_SUCCESS');
  });

  it('Restoring Full Locked Account that does not have TOTP', async () => {
    const user = await createTestAccount();

    // Trigger Temp Lock
    for (let i = 0; i < 5; i++) {
      await loginUser({
        email: user.email,
        password: makeRegisterBody().password,
      });
    }

    // Expire Temp Lock
    await prisma.user.update({
      where: { email: user.email },
      data: { statusChangeTime: subMinutes(new Date(), 20) },
    });
    await redis.del(`user:email:${user.email}`);
    await redis.del(`user:id:${user.id}`);

    // Trigger Full Lock
    const resLocked = await loginUser({
      email: user.email,
      password: makeRegisterBody().password,
    });

    validateResponse(resLocked, 'E-AUTH.FULL_VERIFICATION_REQUIRED');

    const token = await getToken(user.email, 'Adaptive-Email-Verification');

    // Verify
    const res = await request(app).get(`${BASE_URL}/auth/verify-email`).query({
      token,
    });

    validateResponse(res, 'S-AUTH.PASSWORD_RESET_REQUIRED');

    const csrfRes = await getCsrfToken(
      res.body.data.passwordResetAccessToken as string
    );

    const password = genPassword();

    // Reset Password
    const resetPassword = await request(app)
      .post(`${BASE_URL}/account/reset-password`)
      .set('Authorization', `Bearer ${res.body.data.passwordResetAccessToken}`)
      .set('X-CSRF-Token', csrfRes.csrfToken)
      .set('Cookie', csrfRes.csrfCookie)
      .send({
        password,
      });

    validateResponse(resetPassword, 'S-ACCOUNT.PASSWORD_RESET_COMPLETED');

    // Login
    const resLogin = await loginUser({
      email: user.email,
      password,
    });

    validateResponse(resLogin, 'S-AUTH.LOGIN_SUCCESS');
  });

  it('Restoring Full Locked Account that does have TOTP', async () => {
    const user = await createTestAccount();
    const cookieHeader = `${user.refreshTokenCookie}; ${user.csrfCookie}`;

    // Setup 2FA
    const res = await request(app)
      .post(`${BASE_URL}/tfa/setup`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', user.csrfToken);

    validateResponse(res, 'S-TFA.SETUP_INITIATED');

    const secret = res.body.data.manualEntryCode as string;
    const totpToken = authenticator.generate(secret);

    // Enable 2FA
    const res_2 = await request(app)
      .post(`${BASE_URL}/tfa/enable`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', user.csrfToken)
      .send({
        token: totpToken,
      });

    validateResponse(res_2, 'S-TFA.SETUP_COMPLETED');

    // Trigger Temp Lock
    for (let i = 0; i < 5; i++) {
      await loginUser({
        email: user.email,
        password: makeRegisterBody().password,
      });
    }

    // Expire Temp Lock
    await prisma.user.update({
      where: { email: user.email },
      data: { statusChangeTime: subMinutes(new Date(), 20) },
    });
    await redis.del(`user:email:${user.email}`);
    await redis.del(`user:id:${user.id}`);

    // Trigger Full Lock
    const resLocked = await loginUser({
      email: user.email,
      password: makeRegisterBody().password,
    });

    validateResponse(resLocked, 'E-AUTH.FULL_VERIFICATION_REQUIRED');

    const resVerify = await request(app)
      .post(`${BASE_URL}/auth/verify-email`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie)
      .send({
        email: user.email,
        totp: authenticator.generate(secret),
      });

    validateResponse(resVerify, 'S-AUTH.PASSWORD_RESET_REQUIRED');

    const password = genPassword();

    const csrfRes_2 = await getCsrfToken(
      resVerify.body.data.passwordResetAccessToken as string
    );

    const resetPassword = await request(app)
      .post(`${BASE_URL}/account/reset-password`)
      .set(
        'Authorization',
        `Bearer ${resVerify.body.data.passwordResetAccessToken}`
      )
      .set('X-CSRF-Token', csrfRes_2.csrfToken)
      .set('Cookie', csrfRes_2.csrfCookie)
      .send({
        password,
      });

    validateResponse(resetPassword, 'S-ACCOUNT.PASSWORD_RESET_COMPLETED');

    // Login with new password
    const resLogin = await loginUser({
      email: user.email,
      password,
    });

    validateResponse(resLogin, 'S-AUTH.LOGIN_TFA_REQUIRED');

    // Verify 2FA to complete login
    const verify2Fa = await request(app)
      .post(`${BASE_URL}/auth/verify-2fa`)
      .set('Cookie', csrfRes_2.csrfCookie)
      .set('X-CSRF-Token', csrfRes_2.csrfToken)
      .send({
        challengeToken: resLogin.body.data.challengeToken as string,
        tfaCode: authenticator.generate(secret),
      });

    validateResponse(verify2Fa, 'S-AUTH.TFA_VERIFIED');
  });

  it('should allow login after waiting out the temporary lock duration', async () => {
    const user = await createTestAccount();

    // Trigger Temp Lock
    for (let i = 0; i < 5; i++) {
      await loginUser({
        email: user.email,
        password: makeRegisterBody().password,
      });
    }

    const resLocked = await loginUser({
      email: user.email,
      password: makeRegisterBody().password,
    });

    validateResponse(resLocked, 'E-AUTH.TEMPORARY_LOCK');

    // Expire Temp Lock
    await prisma.user.update({
      where: { email: user.email },
      data: { statusChangeTime: subMinutes(new Date(), 20) },
    });
    await redis.del(`user:email:${user.email}`);
    await redis.del(`user:id:${user.id}`);

    // Login Successfully
    const resSuccess = await loginUser({
      email: user.email,
      password: user.password,
    });

    validateResponse(resSuccess, 'S-AUTH.LOGIN_SUCCESS');
  });
});
