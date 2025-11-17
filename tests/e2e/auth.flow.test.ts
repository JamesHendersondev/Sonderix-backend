import { faker } from '@faker-js/faker';
import { subMinutes } from 'date-fns';
import jwt from 'jsonwebtoken';
import { authenticator } from 'otplib';
import createTestAccount, {
  findUserSession,
  genPassword,
} from 'tests/helpers/auth.helper';
import getToken from 'tests/utils/emailQueue.utils';
import { describe, expect, it } from 'vitest';

import prisma from '@/lib/prisma';
import type { RegisterUserInputType } from '@/modules/auth/auth.dto';
import type { SanitizedUserType } from '@/modules/types/response.type';
import ErrorCodes from '@/shared/constants/error-codes';

import validateResponse from '../utils/responseValidate';
import request from '../utils/Wrapper/request';

describe('Auth registration | POST /register', () => {
  it('should register a new user successfully with valid data', async () => {
    const body: RegisterUserInputType['body'] = {
      email: faker.internet.email(),
      password: genPassword(),
      name: faker.person.firstName(),
    };

    const user = await request('auth.register').send(body);

    const userData: SanitizedUserType = user.body.data as SanitizedUserType;

    validateResponse(user, 'S-AUTH.REGISTER');

    if (!userData.role || !userData.name || !userData.email) {
      throw Error('Missing or invalid fields in userData object');
    }
  });

  it('should return 409 Conflict when email is already taken', async () => {
    const body: RegisterUserInputType['body'] = {
      email: faker.internet.email(),
      password: genPassword(),
      name: faker.person.firstName(),
    };

    const user_1 = await request('auth.register').send(body);

    const userData: SanitizedUserType = user_1.body.data as SanitizedUserType;

    validateResponse(user_1, 'S-AUTH.REGISTER');

    if (!userData.role || !userData.name || !userData.email) {
      throw Error('Missing or invalid fields in userData object');
    }

    const user = await request('auth.register').send(body);

    expect(user.status).toBe(ErrorCodes.USER.USER_ALREADY_EXISTS.statusCode);
    expect(typeof user.body).toBe('object');
    expect(user.body.message).toBe(ErrorCodes.USER.USER_ALREADY_EXISTS.message);
    expect(user.body.code).toBe(ErrorCodes.USER.USER_ALREADY_EXISTS.code);
  });

  it('should return 400 Bad Request for invalid email', async () => {
    const body: RegisterUserInputType['body'] = {
      email: faker.person.firstName(),
      password: genPassword(),
      name: faker.person.firstName(),
    };

    const user = await request('auth.register').send(body);

    expect(user.status).toBe(ErrorCodes.VALIDATION.VALIDATION_ERROR.statusCode);
    expect(user.body.message).toBe('Validation error: Invalid email address');
    expect(user.body.code).toBe(ErrorCodes.VALIDATION.VALIDATION_ERROR.code);
  });
});

// ----------------------------------------------------------

describe('Auth Verification | GET /verify-email', () => {
  it("should verify a user's email with a valid token", async () => {
    const body: RegisterUserInputType['body'] = {
      email: faker.internet.email(),
      password: genPassword(),
      name: faker.person.firstName(),
    };
    const user_1 = await request('auth.register').send(body);

    const userData: SanitizedUserType = user_1.body.data as SanitizedUserType;

    validateResponse(user_1, 'S-AUTH.REGISTER');

    if (!userData.role || !userData.name || !userData.email) {
      throw Error('Missing or invalid fields in userData object');
    }

    const token = await getToken(body.email, 'send-verification-email');

    const verifyEmailAddress = await request('auth.verifyEmail').query({
      token,
    });

    validateResponse(verifyEmailAddress, 'S-AUTH.EMAIL_VERIFIED');
  });

  it('should return an error for a used token', async () => {
    const body: RegisterUserInputType['body'] = {
      email: faker.internet.email(),
      password: genPassword(),
      name: faker.person.firstName(),
    };
    const user_1 = await request('auth.register').send(body);

    const userData: SanitizedUserType = user_1.body.data as SanitizedUserType;

    validateResponse(user_1, 'S-AUTH.REGISTER');

    if (!userData.role || !userData.name || !userData.email) {
      throw Error('Missing or invalid fields in userData object');
    }

    const token = await getToken(body.email, 'send-verification-email');

    const verifyEmailAddress_1 = await request('auth.verifyEmail').query({
      token,
    });

    validateResponse(verifyEmailAddress_1, 'S-AUTH.EMAIL_VERIFIED');

    const verifyEmailAddress = await request('auth.verifyEmail').query({
      token,
    });

    expect(verifyEmailAddress.status).toBe(
      ErrorCodes.AUTH.INVALID_VERIFICATION_TOKEN.statusCode
    );
    expect(Array.isArray(verifyEmailAddress.body)).toBe(false);
    expect(typeof verifyEmailAddress.body).toBe('object');
    expect(verifyEmailAddress.body.message).toBe(
      ErrorCodes.AUTH.INVALID_VERIFICATION_TOKEN.message
    );
    expect(verifyEmailAddress.body.code).toBe(
      ErrorCodes.AUTH.INVALID_VERIFICATION_TOKEN.code
    );
  });

  it('should return an error for an invalid token', async () => {
    const verifyEmailAddress = await request('auth.verifyEmail').query({
      token: 'qZwCplRNK1E-8oMqP4V75GcWjpmJmcTsGidSFWE3wZk',
    });

    expect(verifyEmailAddress.status).toBe(
      ErrorCodes.AUTH.INVALID_VERIFICATION_TOKEN.statusCode
    );
    expect(Array.isArray(verifyEmailAddress.body)).toBe(false);
    expect(typeof verifyEmailAddress.body).toBe('object');
    expect(verifyEmailAddress.body.message).toBe(
      ErrorCodes.AUTH.INVALID_VERIFICATION_TOKEN.message
    );
    expect(verifyEmailAddress.body.code).toBe(
      ErrorCodes.AUTH.INVALID_VERIFICATION_TOKEN.code
    );
  });

  it('should return an error for a expired token', async () => {
    const body: RegisterUserInputType['body'] = {
      email: faker.internet.email(),
      password: genPassword(),
      name: faker.person.firstName(),
    };
    const user_1 = await request('auth.register').send(body);

    const userData: SanitizedUserType = user_1.body.data as SanitizedUserType;

    validateResponse(user_1, 'S-AUTH.REGISTER');

    if (!userData.role || !userData.name || !userData.email) {
      throw Error('Missing or invalid fields in userData object');
    }

    const token = await getToken(body.email, 'send-verification-email');

    if (!token) throw new Error('Verification Token Not found');

    await prisma.user.update({
      where: { email: body.email },
      data: {
        verificationToken: {
          updateMany: {
            where: { purpose: 'EMAIL_VERIFICATION' },
            data: { expires: subMinutes(new Date(), 5) },
          },
        },
      },
    });

    const verifyEmailAddress = await request('auth.verifyEmail').query({
      token,
    });

    expect(verifyEmailAddress.status).toBe(
      ErrorCodes.AUTH.VERIFICATION_TOKEN_EXPIRED.statusCode
    );
    expect(verifyEmailAddress.body.message).toBe(
      ErrorCodes.AUTH.VERIFICATION_TOKEN_EXPIRED.message
    );
    expect(verifyEmailAddress.body.code).toBe(
      ErrorCodes.AUTH.VERIFICATION_TOKEN_EXPIRED.code
    );
  });
});

// ----------------------------------------------------------

describe('Auth Login | POST /auth/login', () => {
  it('should fail if user is not verified', async () => {
    const body: RegisterUserInputType['body'] = {
      email: faker.internet.email(),
      password: genPassword(),
      name: faker.person.firstName(),
    };

    const user_1 = await request('auth.register').send(body);

    const userData: SanitizedUserType = user_1.body.data as SanitizedUserType;

    validateResponse(user_1, 'S-AUTH.REGISTER');

    if (!userData.role || !userData.name || !userData.email) {
      throw Error('Missing or invalid fields in userData object');
    }

    delete body.name;

    const login = await request('auth.login').send(body);

    expect(login.status).toBe(ErrorCodes.AUTH.EMAIL_NOT_VERIFIED.statusCode);
    expect(login.body.message).toBe(ErrorCodes.AUTH.EMAIL_NOT_VERIFIED.message);
    expect(login.body.code).toBe(ErrorCodes.AUTH.EMAIL_NOT_VERIFIED.code);
  });

  it('should log in a verified user and return a JWT', async () => {
    const body: RegisterUserInputType['body'] = {
      email: faker.internet.email(),
      password: genPassword(),
      name: faker.person.firstName(),
    };
    const user_1 = await request('auth.register').send(body);

    const userData: SanitizedUserType = user_1.body.data as SanitizedUserType;

    validateResponse(user_1, 'S-AUTH.REGISTER');

    if (!userData.role || !userData.name || !userData.email) {
      throw Error('Missing or invalid fields in userData object');
    }

    const token = await getToken(body.email, 'send-verification-email');

    await request('auth.verifyEmail').query({ token });

    delete body.name;

    const login = await request('auth.login').send(body);

    validateResponse(login, 'S-AUTH.LOGIN_SUCCESS');
  });

  it('should return a 2FA challenge for a user with 2FA enabled', async () => {
    const body: RegisterUserInputType['body'] = {
      email: faker.internet.email(),
      password: genPassword(),
      name: faker.person.firstName(),
    };
    const user_1 = await request('auth.register').send(body);

    const userData: SanitizedUserType = user_1.body.data as SanitizedUserType;

    validateResponse(user_1, 'S-AUTH.REGISTER');

    if (!userData.role || !userData.name || !userData.email) {
      throw Error('Missing or invalid fields in userData object');
    }

    const token = await getToken(body.email, 'send-verification-email');

    await request('auth.verifyEmail').query({ token });

    await prisma.user.update({
      where: { email: body.email },
      data: {
        authenticator: {
          upsert: {
            create: {
              active: true,
              hashedEmailCode: 'test123',
              encryptedTotpSecret: 'test123',
            },
            update: {
              active: true,
              hashedEmailCode: 'test123',
              encryptedTotpSecret: 'test123',
            },
          },
        },
      },
    });

    delete body.name;

    const login = await request('auth.login').send(body);

    validateResponse(login, 'S-AUTH.LOGIN_TFA_REQUIRED');
  });
});

describe('Resend Verification | POST /auth/resend-verification', () => {
  it('should resend the verification email for an unverified user', async () => {
    const body: RegisterUserInputType['body'] = {
      email: faker.internet.email(),
      password: genPassword(),
      name: faker.person.firstName(),
    };

    const user_1 = await request('auth.register').send(body);

    const userData: SanitizedUserType = user_1.body.data as SanitizedUserType;

    validateResponse(user_1, 'S-AUTH.REGISTER');

    if (!userData.role || !userData.name || !userData.email) {
      throw Error('Missing or invalid fields in userData object');
    }

    const tokensBefore = await getToken(
      body.email,
      'send-verification-email',
      true
    );

    expect(tokensBefore).not.toBeUndefined();
    expect(tokensBefore?.length).toBe(1);

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { password, name, ...rest } = body;

    const resendEmail = await request('auth.resendVerification').send(rest);

    validateResponse(resendEmail, 'S-AUTH.EMAIL_VERIFICATION_RESENT');

    const tokensAfter = await getToken(
      body.email,
      'send-verification-email',
      true
    );

    expect(tokensAfter).not.toBeUndefined();
    expect(tokensAfter?.length).toBe(2);
  });

  it('should return 409 Conflict if the user is already verified', async () => {
    const body: RegisterUserInputType['body'] = {
      email: faker.internet.email(),
      password: genPassword(),
      name: faker.person.firstName(),
    };

    const user_1 = await request('auth.register').send(body);

    const userData: SanitizedUserType = user_1.body.data as SanitizedUserType;

    validateResponse(user_1, 'S-AUTH.REGISTER');

    if (!userData.role || !userData.name || !userData.email) {
      throw Error('Missing or invalid fields in userData object');
    }

    const token = await getToken(body.email, 'send-verification-email');

    const verifyEmailAddress = await request('auth.verifyEmail').query({
      token,
    });

    validateResponse(verifyEmailAddress, 'S-AUTH.EMAIL_VERIFIED');

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { password, name, ...rest } = body;

    const resendEmail = await request('auth.resendVerification').send(rest);

    expect(resendEmail.status).toBe(
      ErrorCodes.AUTH.EMAIL_ALREADY_VERIFIED.statusCode
    );
    expect(resendEmail.body.message).toBe(
      ErrorCodes.AUTH.EMAIL_ALREADY_VERIFIED.message
    );
    expect(resendEmail.body.code).toBe(
      ErrorCodes.AUTH.EMAIL_ALREADY_VERIFIED.code
    );
  });

  it('should return 404 Saying User Not Found', async () => {
    const body = {
      email: faker.internet.email(),
    };

    const resendEmail = await request('auth.resendVerification').send(body);

    expect(resendEmail.status).toBe(ErrorCodes.USER.USER_NOT_FOUND.statusCode);
    expect(resendEmail.body.message).toBe(
      ErrorCodes.USER.USER_NOT_FOUND.message
    );
    expect(resendEmail.body.code).toBe(ErrorCodes.USER.USER_NOT_FOUND.code);
  });
});

describe('Session', () => {
  it('List and Identify Current Session', async () => {
    const user = await createTestAccount();

    const res_login = await request('auth.login').send({
      email: user.email,
      password: user.password,
    });

    if (!res_login.body.data) {
      console.error('Error: Login User', res_login.body);
      throw new Error('Invalid register response');
    }

    const session = await request('auth.sessions')
      .set('Authorization', user.accessToken)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie);
    const decoded = jwt.decode(user.accessToken);

    if (!decoded || typeof decoded !== 'object') {
      throw new Error('Invalid JWT token');
    }

    const decodeJwt = decoded as jwt.JwtPayload & { sid: string };

    validateResponse(session, 'S-AUTH.SESSIONS_LISTED');
    expect(session.body.data.sessions).toBeDefined();
    expect(session.body.data.sessions.length).toBe(2);
    expect(
      session.body.data.sessions.filter(
        (s: { isCurrent: boolean }) => s.isCurrent
      )[0].id
    ).toEqual(decodeJwt.sid);
  });

  it('Verify a user can revoke one of their other sessions.', async () => {
    const user = await createTestAccount();

    const res_login = await request('auth.login').send({
      email: user.email,
      password: user.password,
    });

    if (!res_login.body.data) {
      console.error('Error: Login User', res_login.body);
      throw new Error('Invalid register response');
    }

    const sessionId = await findUserSession(user.email);

    const sessionDel = await request('auth.deleteSession', sessionId.id)
      .set('Authorization', user.accessToken)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie);

    validateResponse(sessionDel, 'S-AUTH.SESSION_REVOKED');

    const session = await request('auth.sessions')
      .set('Authorization', user.accessToken)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie);

    const decoded = jwt.decode(user.accessToken);

    if (!decoded || typeof decoded !== 'object') {
      throw new Error('Invalid JWT token');
    }

    const decodeJwt = decoded as jwt.JwtPayload & { sid: string };

    validateResponse(session, 'S-AUTH.SESSIONS_LISTED');
    expect(session.body.data.sessions).toBeDefined();
    expect(session.body.data.sessions.length).toBe(1);
    expect(
      session.body.data.sessions.filter(
        (s: { isCurrent: boolean }) => s.isCurrent
      )[0].id
    ).toEqual(decodeJwt.sid);
  });

  it('Verify the "panic button" functionality.', async () => {
    const user = await createTestAccount();

    const res_login = await request('auth.login').send({
      email: user.email,
      password: user.password,
    });

    if (!res_login.body.data) {
      console.error('Error: Login User', res_login.body);
      throw new Error('Invalid register response');
    }

    const res_login_2 = await request('auth.login').send({
      email: user.email,
      password: user.password,
    });

    if (!res_login_2.body.data) {
      console.error('Error: Login User', res_login_2.body);
      throw new Error('Invalid register response');
    }

    const sessionsDel = await request('auth.deleteOtherSessions')
      .set('Authorization', user.accessToken)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie);

    validateResponse(sessionsDel, 'S-AUTH.OTHER_SESSIONS_REVOKED');

    const session = await request('auth.sessions')
      .set('Authorization', user.accessToken)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie);

    validateResponse(session, 'S-AUTH.SESSIONS_LISTED');

    const decoded = jwt.decode(user.accessToken);

    if (!decoded || typeof decoded !== 'object') {
      throw new Error('Invalid JWT token');
    }

    const decodeJwt = decoded as jwt.JwtPayload & { sid: string };

    expect(session.status).toBe(200);
    expect(session.body.data.sessions).toBeDefined();
    expect(session.body.data.sessions.length).toBe(1);
    expect(
      session.body.data.sessions.filter(
        (s: { isCurrent: boolean }) => s.isCurrent
      )[0].id
    ).toEqual(decodeJwt.sid);
  });

  it('Verify the "Refreshing" Refresh Token (Rotation) functionality.', async () => {
    const user = await createTestAccount();

    const rotate = await request('auth.refresh')
      .set('Cookie', `${user.refreshTokenCookie}; ${user.csrfCookie}`)
      .set('X-CSRF-Token', user.accessToken);

    validateResponse(rotate, 'S-AUTH.SESSION_REFRESHED');
  });

  it('Verify the "Refreshing" Refresh Token Error.', async () => {
    const user = await createTestAccount();

    const rotate = await request('auth.refresh')
      .set('Cookie', user.csrfCookie)
      .set('X-CSRF-Token', user.accessToken);

    expect(rotate.status).toBe(
      ErrorCodes.AUTH.REFRESH_TOKEN_NOT_FOUND.statusCode
    );
    expect(rotate.body.code).toBe(ErrorCodes.AUTH.REFRESH_TOKEN_NOT_FOUND.code);
    expect(rotate.body.message).toBe(
      ErrorCodes.AUTH.REFRESH_TOKEN_NOT_FOUND.message
    );
  });

  it('Verify the "Refreshing" Refresh Token Error by sending Invalid Refresh Token', async () => {
    const user = await createTestAccount();

    const rotate = await request('auth.refresh')
      .set(
        'Cookie',
        `refresh_token=4JqroV_RupQ_2NMWKg532Vpia5xvqjPMEVbhw9TaDqw; ${user.csrfCookie}`
      )
      .set('X-CSRF-Token', user.accessToken);

    expect(rotate.status).toBe(ErrorCodes.AUTH.SESSION_NOT_FOUND.statusCode);
    expect(rotate.body.code).toBe(ErrorCodes.AUTH.SESSION_NOT_FOUND.code);
    expect(rotate.body.message).toBe(ErrorCodes.AUTH.SESSION_NOT_FOUND.message);
  });

  it('verify 2fa', async () => {
    const userData = await createTestAccount();

    const cookieHeader = `${userData.refreshTokenCookie}; ${userData.csrfCookie}`;
    const res = await request('tfa.setup')
      .set('Authorization', userData.accessToken)
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', userData.csrfToken);

    validateResponse(res, 'S-TFA.SETUP_INITIATED');

    //--

    const secret = res.body.data.manualEntryCode as string;
    const token = authenticator.generate(secret);

    const res_2 = await request('tfa.enable')
      .set('Authorization', userData.accessToken)
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', userData.csrfToken)
      .send({
        token: token,
      });

    validateResponse(res_2, 'S-TFA.SETUP_COMPLETED');
    expect(Array.isArray(res_2.body.data.recoveryCodes)).toBe(true);

    // --

    const login = await request('auth.login').send({
      email: userData.email,
      password: userData.password,
    });

    validateResponse(login, 'S-AUTH.LOGIN_TFA_REQUIRED');
    const token_2 = authenticator.generate(secret);

    const csrfRes = await request('auth.csrfToken').set(
      'Authorization',
      login.body.data.challengeToken as string
    );

    const headerValue = csrfRes.headers['set-cookie'];

    const cookies: string[] = Array.isArray(headerValue)
      ? headerValue
      : [headerValue];

    const csrfCookie = cookies[0].split(';')[0];
    const csrfToken = csrfRes.body.data.csrfToken as string;

    const verify2Fa = await request('auth.verify2fa')
      .set('Cookie', csrfCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({
        challengeToken: login.body.data.challengeToken as string,
        tfaCode: token_2,
      });

    validateResponse(verify2Fa, 'S-AUTH.TFA_VERIFIED');
  });
});
