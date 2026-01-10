import request from 'supertest';
import createTestAccount from 'tests/helpers/auth.helper';
import getToken from 'tests/utils/emailQueue.utils';
import validateResponse from 'tests/utils/responseValidate';
import { describe, it } from 'vitest';

import app from '@/app';
import { env } from '@/config/env';
import prisma from '@/lib/prisma';

const BASE_URL = env.TEST_DEFAULT_BASE_PATH;

describe('Lifecycle Edge Cases', () => {
  it('Token Reuse: Password reset token cannot be used twice', async () => {
    const user = await createTestAccount();

    await request(app)
      .post(`${BASE_URL}/account/forgot-password`)
      .send({ email: user.email });
    const token = await getToken(user.email, 'send-password-reset-email');

    const res1 = await request(app)
      .post(`${BASE_URL}/account/reset-password`)
      .send({ token, password: 'NewPassword123!' });
    validateResponse(res1, 'S-ACCOUNT.PASSWORD_RESET_COMPLETED');

    const res2 = await request(app)
      .post(`${BASE_URL}/account/reset-password`)
      .send({ token, password: 'NewPassword123!' });

    validateResponse(res2, 'E-AUTH.INVALID_VERIFICATION_TOKEN');
  });

  it('Email Change: Cannot verify expired token', async () => {
    const user = await createTestAccount();
    const newEmail = `new_${user.email}`;

    await request(app)
      .post(`${BASE_URL}/users/me/email`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('Cookie', user.csrfCookie)
      .set('X-CSRF-Token', user.csrfToken)
      .send({ newEmail, currentPassword: user.password });

    const token = await getToken(newEmail, 'send-verification-email');

    const dbUser = await prisma.user.findUnique({
      where: { email: user.email },
    });
    await prisma.verificationToken.updateMany({
      where: { identifier: dbUser?.id },
      data: { expires: new Date(Date.now() - 10000) },
    });

    const res = await request(app)
      .get(`${BASE_URL}/auth/verify-email`)
      .query({ token });

    validateResponse(res, 'E-AUTH.VERIFICATION_TOKEN_EXPIRED');
  });
});
