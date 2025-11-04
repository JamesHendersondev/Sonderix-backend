import prisma from '@/lib/prisma';
import emailQueue from '@/lib/queue';
import { passwordRegex } from '@/modules/account/account.dto';
import { RegisterUserInputType } from '@/modules/auth/auth.dto';
import type { SanitizedUser } from '@/modules/auth/auth.types';
import ErrorCodes from '@/shared/constants/error-codes';
import { faker } from '@faker-js/faker';
import { subMinutes } from 'date-fns';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import createTestAccount, { findUserSession } from 'tests/helpers/auth.helper';
import { describe, expect, it } from 'vitest';
import app from '../../src/app';

const genPassword = (): string => {
  const pwd = faker.internet.password({
    length: 16,
    pattern: /[A-Za-z0-9!@#$%^&*()]/,
  });
  return passwordRegex.test(pwd) ? pwd : genPassword();
};

describe('Auth registration | POST /register', () => {
  it('should register a new user successfully with valid data', async () => {
    const body: RegisterUserInputType['body'] = {
      email: faker.internet.email(),
      password: genPassword(),
      name: faker.person.firstName(),
    };

    const user = await request(app).post('/register').send(body);

    const userData: SanitizedUser = user.body.data;

    expect(user.status).toBe(201);
    expect(user.body).toBeDefined();
    expect(user.body.message).toBe('User registered successfully');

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

    const user_1 = await request(app).post('/register').send(body);

    const userData: SanitizedUser = user_1.body.data;

    expect(user_1.status).toBe(201);
    expect(user_1.body).toBeDefined();
    expect(user_1.body.message).toBe('User registered successfully');

    if (!userData.role || !userData.name || !userData.email) {
      throw Error('Missing or invalid fields in userData object');
    }

    const user = await request(app).post('/register').send(body);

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

    const user = await request(app).post('/register').send(body);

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
    const user_1 = await request(app).post('/register').send(body);

    const userData: SanitizedUser = user_1.body.data;

    expect(user_1.status).toBe(201);
    expect(user_1.body).toBeDefined();
    expect(user_1.body.message).toBe('User registered successfully');

    if (!userData.role || !userData.name || !userData.email) {
      throw Error('Missing or invalid fields in userData object');
    }

    const token: string = (await emailQueue.getJobs(['waiting'])).find(
      (job) =>
        job.data.email === body.email && job.name === 'send-verification-email'
    )?.data.token;

    const verifyEmailAddress = await request(app).get(
      `/verify-email?token=${token}`
    );

    expect(verifyEmailAddress.status).toBe(200);
    expect(verifyEmailAddress.body.message).toBe('User verified successfully');
  });

  it('should return an error for a used token', async () => {
    const body: RegisterUserInputType['body'] = {
      email: faker.internet.email(),
      password: genPassword(),
      name: faker.person.firstName(),
    };
    const user_1 = await request(app).post('/register').send(body);

    const userData: SanitizedUser = user_1.body.data;

    expect(user_1.status).toBe(201);
    expect(user_1.body).toBeDefined();
    expect(user_1.body.message).toBe('User registered successfully');

    if (!userData.role || !userData.name || !userData.email) {
      throw Error('Missing or invalid fields in userData object');
    }

    const token: string = (await emailQueue.getJobs(['waiting'])).find(
      (job) => job.data.email === body.email
    )?.data.token;

    const verifyEmailAddress_1 = await request(app).get(
      `/verify-email?token=${token}`
    );

    expect(verifyEmailAddress_1.status).toBe(200);
    expect(verifyEmailAddress_1.body.message).toBe(
      'User verified successfully'
    );

    const verifyEmailAddress = await request(app).get(
      `/verify-email?token=${token}`
    );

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
    const verifyEmailAddress = await request(app).get(
      '/verify-email?token=qZwCplRNK1E-8oMqP4V75GcWjpmJmcTsGidSFWE3wZk'
    );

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
    const user_1 = await request(app).post('/register').send(body);

    const userData: SanitizedUser = user_1.body.data;

    expect(user_1.status).toBe(201);
    expect(user_1.body).toBeDefined();
    expect(user_1.body.message).toBe('User registered successfully');

    if (!userData.role || !userData.name || !userData.email) {
      throw Error('Missing or invalid fields in userData object');
    }

    const token: string = (await emailQueue.getJobs(['waiting'])).find(
      (job) => job.data.email === body.email
    )?.data.token;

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

    const verifyEmailAddress = await request(app).get(
      `/verify-email?token=${token}`
    );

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

describe('Auth Login | POST /login', () => {
  it('should fail if user is not verified', async () => {
    const body: RegisterUserInputType['body'] = {
      email: faker.internet.email(),
      password: genPassword(),
      name: faker.person.firstName(),
    };

    const user_1 = await request(app).post('/register').send(body);

    const userData: SanitizedUser = user_1.body.data;

    expect(user_1.status).toBe(201);
    expect(user_1.body).toBeDefined();
    expect(user_1.body.message).toBe('User registered successfully');

    if (!userData.role || !userData.name || !userData.email) {
      throw Error('Missing or invalid fields in userData object');
    }

    delete body.name;

    const login = await request(app).post('/login').send(body);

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
    const user_1 = await request(app).post('/register').send(body);

    const userData: SanitizedUser = user_1.body.data;

    expect(user_1.status).toBe(201);
    expect(user_1.body).toBeDefined();
    expect(user_1.body.message).toBe('User registered successfully');

    if (!userData.role || !userData.name || !userData.email) {
      throw Error('Missing or invalid fields in userData object');
    }

    const token: string = (await emailQueue.getJobs(['waiting'])).find(
      (job) => job.data.email === body.email
    )?.data.token;

    await request(app).get(`/verify-email?token=${token}`);

    delete body.name;

    const login = await request(app).post('/login').send(body);

    expect(login.status).toBe(200);
    expect(login.body.message).toBe('User Login Successfully');
    expect(login.body.data.tfaRequired).toBe(false);
    expect(typeof login.body.data.accessToken).toBe('string');
  });

  it('should return a 2FA challenge for a user with 2FA enabled', async () => {
    const body: RegisterUserInputType['body'] = {
      email: faker.internet.email(),
      password: genPassword(),
      name: faker.person.firstName(),
    };
    const user_1 = await request(app).post('/register').send(body);

    const userData: SanitizedUser = user_1.body.data;

    expect(user_1.status).toBe(201);
    expect(user_1.body).toBeDefined();
    expect(user_1.body.message).toBe('User registered successfully');

    if (!userData.role || !userData.name || !userData.email) {
      throw Error('Missing or invalid fields in userData object');
    }

    const token: string = (await emailQueue.getJobs(['waiting'])).find(
      (job) => job.data.email === body.email
    )?.data.token;

    await request(app).get(`/verify-email?token=${token}`);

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

    const login = await request(app).post('/login').send(body);

    expect(login.status).toBe(200);
    expect(login.body.message).toBe(
      'Password verified. Please complete the second factor'
    );
    expect(login.body.data.tfaRequired).toBe(true);
    expect(typeof login.body.data.accessToken).toBe('string');
  });
});

describe('Resend Verification | POST /resend-verification', () => {
  it('should resend the verification email for an unverified user', async () => {
    const body: RegisterUserInputType['body'] = {
      email: faker.internet.email(),
      password: genPassword(),
      name: faker.person.firstName(),
    };

    const user_1 = await request(app).post('/register').send(body);

    const userData: SanitizedUser = user_1.body.data;

    expect(user_1.status).toBe(201);
    expect(user_1.body).toBeDefined();
    expect(user_1.body.message).toBe('User registered successfully');

    if (!userData.role || !userData.name || !userData.email) {
      throw Error('Missing or invalid fields in userData object');
    }

    const tokensBefore: string[] = (await emailQueue.getJobs(['waiting']))
      .filter((job) => job.data.email === body.email)
      .map((job) => job.data.token);

    expect(tokensBefore.length).toBe(1);
    const { password, name, ...rest } = body;

    const resendEmail = await request(app)
      .post('/resend-verification')
      .send(rest);

    expect(resendEmail.status).toBe(200);
    expect(resendEmail.body.message).toBe(
      'A new verification email has been sent.'
    );

    const tokensAfter: string[] = (await emailQueue.getJobs(['waiting']))
      .filter((job) => job.data.email === body.email)
      .map((job) => job.data.token);

    expect(tokensAfter.length).toBe(2);
  });

  it('should return 409 Conflict if the user is already verified', async () => {
    const body: RegisterUserInputType['body'] = {
      email: faker.internet.email(),
      password: genPassword(),
      name: faker.person.firstName(),
    };

    const user_1 = await request(app).post('/register').send(body);

    const userData: SanitizedUser = user_1.body.data;

    expect(user_1.status).toBe(201);
    expect(user_1.body).toBeDefined();
    expect(user_1.body.message).toBe('User registered successfully');

    if (!userData.role || !userData.name || !userData.email) {
      throw Error('Missing or invalid fields in userData object');
    }

    const token: string = (await emailQueue.getJobs(['waiting'])).find(
      (job) => job.data.email === body.email
    )?.data.token;

    const verifyEmailAddress = await request(app).get(
      `/verify-email?token=${token}`
    );

    expect(verifyEmailAddress.status).toBe(200);
    expect(verifyEmailAddress.body.message).toBe('User verified successfully');

    const { password, name, ...rest } = body;

    const resendEmail = await request(app)
      .post('/resend-verification')
      .send(rest);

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

    const resendEmail = await request(app)
      .post('/resend-verification')
      .send(body);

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

    const res_login = await request(app).post('/login').send({
      email: user.email,
      password: user.password,
    });

    if (!res_login.body.data) {
      console.error('Error: Login User', res_login.body);
      throw new Error('Invalid register response');
    }

    const session = await request(app)
      .get('/sessions')
      .set('authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie);

    const decodeJwt = jwt.decode(user.accessToken)! as jwt.JwtPayload & {
      sid: string;
    };

    expect(session.status).toBe(200);
    expect(session.body.sessions).toBeDefined();
    expect(session.body.sessions.length).toBe(2);
    expect(
      session.body.sessions.filter(
        (s: { isCurrent: boolean }) => s.isCurrent
      )[0].id
    ).toEqual(decodeJwt.sid);
  });

  it('Verify a user can revoke one of their other sessions.', async () => {
    const user = await createTestAccount();

    const res_login = await request(app).post('/login').send({
      email: user.email,
      password: user.password,
    });

    if (!res_login.body.data) {
      console.error('Error: Login User', res_login.body);
      throw new Error('Invalid register response');
    }

    const sessionId = await findUserSession(user.email);

    const sessionDel = await request(app)
      .delete(`/sessions/${sessionId.id}`)
      .set('authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie);

    expect(sessionDel.status).toBe(204);

    const session = await request(app)
      .get('/sessions')
      .set('authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie);

    const decodeJwt = jwt.decode(user.accessToken)! as jwt.JwtPayload & {
      sid: string;
    };

    expect(session.status).toBe(200);
    expect(session.body.sessions).toBeDefined();
    expect(session.body.sessions.length).toBe(1);
    expect(
      session.body.sessions.filter(
        (s: { isCurrent: boolean }) => s.isCurrent
      )[0].id
    ).toEqual(decodeJwt.sid);
  });

  it('Verify the "panic button" functionality.', async () => {
    const user = await createTestAccount();

    const res_login = await request(app).post('/login').send({
      email: user.email,
      password: user.password,
    });

    if (!res_login.body.data) {
      console.error('Error: Login User', res_login.body);
      throw new Error('Invalid register response');
    }

    const res_login_2 = await request(app).post('/login').send({
      email: user.email,
      password: user.password,
    });

    if (!res_login_2.body.data) {
      console.error('Error: Login User', res_login_2.body);
      throw new Error('Invalid register response');
    }

    //----------GITHUB-CLI-DEBUG----------------

    const sessionTest = await request(app)
      .get('/sessions')
      .set('authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie);

    console.log(
      '\x1b[1;32m' + '='.repeat(process.stdout.columns || 80) + '\x1b[0m'
    );
    console.log('TotaL:');
    console.log(sessionTest.body);
    console.log(
      '\x1b[1;31m' + '-'.repeat(process.stdout.columns || 80) + '\x1b[0m'
    );
    //------------------------------------------

    const sessionsDel = await request(app)
      .post(`/sessions/others`)
      .set('authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie);

    expect(sessionsDel.status).toBe(204);

    const session = await request(app)
      .get('/sessions')
      .set('authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie);

    const decodeJwt = jwt.decode(user.accessToken)! as jwt.JwtPayload & {
      sid: string;
    };

    //----------GITHUB-CLI-DEBUG----------------

    console.log(
      '\x1b[1;32m' + '='.repeat(process.stdout.columns || 80) + '\x1b[0m'
    );
    console.log('After:');
    console.log(session.body);
    console.log(
      '\x1b[1;31m' + '-'.repeat(process.stdout.columns || 80) + '\x1b[0m'
    );
    //------------------------------------------

    expect(session.status).toBe(200);
    expect(session.body.sessions).toBeDefined();
    expect(session.body.sessions.length).toBe(1);
    expect(
      session.body.sessions.filter(
        (s: { isCurrent: boolean }) => s.isCurrent
      )[0].id
    ).toEqual(decodeJwt.sid);
  });
});
