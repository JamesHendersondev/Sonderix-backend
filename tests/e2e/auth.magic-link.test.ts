import { faker } from '@faker-js/faker';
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
});
