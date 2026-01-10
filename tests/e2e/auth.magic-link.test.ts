import { faker } from '@faker-js/faker';
import { subMinutes } from 'date-fns';
import request from 'supertest';
import createTestAccount from 'tests/helpers/auth.helper';
import getToken from 'tests/utils/emailQueue.utils';
import validateResponse from 'tests/utils/responseValidate';
import { describe, expect, it } from 'vitest';

import app from '@/app';
import { env } from '@/config/env';
import prisma from '@/lib/prisma';

const BASE_URL = env.TEST_DEFAULT_BASE_PATH;

describe('Magic Link Authentication Flow', () => {
  describe('Happy Paths', () => {
    it('should register and login a completely new user via Magic Link', async () => {
      const email = faker.internet.email().toLowerCase();

      const resRequest = await request(app)
        .post(`${BASE_URL}/auth/magic-login`)
        .send({ email });

      validateResponse(resRequest, 'S-AUTH.MAGIC_LINK_SENT');

      const token = await getToken(email, 'send-magic-link');
      expect(token).toBeDefined();

      const resVerify = await request(app)
        .post(`${BASE_URL}/auth/verify-magic-token`)
        .send({ token });

      validateResponse(resVerify, 'S-AUTH.LOGIN_SUCCESS');
      expect(resVerify.body.data.accessToken).toBeDefined();
      expect(resVerify.body.data.tfaRequired).toBe(false);

      const user = await prisma.user.findUnique({ where: { email } });
      expect(user).toBeDefined();
      expect(user?.emailVerified).not.toBeNull();
      expect(user?.hashedPassword).toBeNull();
    });

    it('should allow an existing password-based user to login via Magic Link', async () => {
      const user = await createTestAccount();

      const resRequest = await request(app)
        .post(`${BASE_URL}/auth/magic-login`)
        .send({ email: user.email });

      validateResponse(resRequest, 'S-AUTH.MAGIC_LINK_SENT');

      const token = await getToken(user.email, 'send-magic-link');

      const resVerify = await request(app)
        .post(`${BASE_URL}/auth/verify-magic-token`)
        .send({ token });

      validateResponse(resVerify, 'S-AUTH.LOGIN_SUCCESS');
    });
  });

  describe('Validation & Security Edge Cases', () => {
    it('should reject a request with an invalid email format', async () => {
      const res = await request(app)
        .post(`${BASE_URL}/auth/magic-login`)
        .send({ email: 'not-an-email' });

      validateResponse(res, 'E-VALIDATION.VALIDATION_ERROR', {
        message: 'Validation error: Invalid email address',
      });
    });

    it('should reject verification with a non-existent token', async () => {
      const res = await request(app)
        .post(`${BASE_URL}/auth/verify-magic-token`)
        .send({ token: 'invalid-token-string-123' });

      validateResponse(res, 'E-AUTH.INVALID_VERIFICATION_TOKEN');
    });

    it('should reject verification with an empty token', async () => {
      const res = await request(app)
        .post(`${BASE_URL}/auth/verify-magic-token`)
        .send({ token: '' });

      validateResponse(res, 'E-VALIDATION.VALIDATION_ERROR', {
        message:
          'Validation error: Invalid input: expected string, received undefined',
      });
    });

    it('should prevent Cross-Purpose Token Attacks (using Password Reset token for Login)', async () => {
      const user = await createTestAccount();

      await request(app)
        .post(`${BASE_URL}/account/forgot-password`)
        .send({ email: user.email });

      const resetToken = await getToken(
        user.email,
        'send-password-reset-email'
      );

      const resVerify = await request(app)
        .post(`${BASE_URL}/auth/verify-magic-token`)
        .send({ token: resetToken });

      validateResponse(resVerify, 'E-AUTH.INVALID_VERIFICATION_TOKEN');
    });

    it('should reject an expired magic link token', async () => {
      const email = faker.internet.email().toLowerCase();

      await request(app).post(`${BASE_URL}/auth/magic-login`).send({ email });

      const token = await getToken(email, 'send-magic-link');

      const user = await prisma.user.findUniqueOrThrow({ where: { email } });
      await prisma.verificationToken.updateMany({
        where: { identifier: user.id },
        data: { expires: subMinutes(new Date(), 20) },
      });

      const resVerify = await request(app)
        .post(`${BASE_URL}/auth/verify-magic-token`)
        .send({ token });

      validateResponse(resVerify, 'E-AUTH.VERIFICATION_TOKEN_EXPIRED');
    });

    it('should prevent Token Reuse (Replay Attack)', async () => {
      const email = faker.internet.email().toLowerCase();

      await request(app).post(`${BASE_URL}/auth/magic-login`).send({ email });

      const token = await getToken(email, 'send-magic-link');

      const res1 = await request(app)
        .post(`${BASE_URL}/auth/verify-magic-token`)
        .send({ token });
      validateResponse(res1, 'S-AUTH.LOGIN_SUCCESS');

      const res2 = await request(app)
        .post(`${BASE_URL}/auth/verify-magic-token`)
        .send({ token });
      validateResponse(res2, 'E-AUTH.INVALID_VERIFICATION_TOKEN');
    });
  });

  describe('Account Status Enforcement', () => {
    it('should deny Magic Link login if the account is LOCKED', async () => {
      const user = await createTestAccount();

      await request(app)
        .post(`${BASE_URL}/auth/magic-login`)
        .send({ email: user.email });

      const token = await getToken(user.email, 'send-magic-link');

      await prisma.user.update({
        where: { email: user.email },
        data: { status: 'LOCKED' },
      });

      const res = await request(app)
        .post(`${BASE_URL}/auth/verify-magic-token`)
        .send({ token });

      validateResponse(res, 'E-GENERAL.FORBIDDEN');
    });

    it('should deny Magic Link login if the account is DISABLED', async () => {
      const user = await createTestAccount();

      await request(app)
        .post(`${BASE_URL}/auth/magic-login`)
        .send({ email: user.email });

      const token = await getToken(user.email, 'send-magic-link');

      await prisma.user.update({
        where: { email: user.email },
        data: { status: 'DISABLED' },
      });

      const res = await request(app)
        .post(`${BASE_URL}/auth/verify-magic-token`)
        .send({ token });

      validateResponse(res, 'E-GENERAL.FORBIDDEN');
    });
  });
});
