import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../src/app';
import type { SanitizedUser } from '@/modules/auth/auth.types';
import createTestAccount, { findUserSession } from 'tests/helpers/auth.helper';
import ErrorCodes from '@/shared/constants/error-codes';
import jwt from 'jsonwebtoken';
import { env } from '@/config/env';
import prisma from '@/lib/prisma';
import { randomUUID } from 'crypto';
import { subMinutes } from 'date-fns';

describe('User Data Retrieval | GET /me', () => {
  it('should successfully fetch the authenticated user profile', async () => {
    const userData = await createTestAccount();

    const res = await request(app)
      .get('/me')
      .set('Accept', 'application/json')
      .set('authorization', `Bearer ${userData.accessToken}`);

    const userFetchedData: SanitizedUser = res.body.user;
    expect(res.status).toBe(200);
    expect(res.body.user).toBeDefined();

    if (
      !userFetchedData.role ||
      !userFetchedData.name ||
      !userFetchedData.email
    ) {
      throw Error('Missing or invalid fields in userData object');
    }
  });

  it('should Send Error | Auth Header Missing', async () => {
    const res = await request(app).get('/me').set('Accept', 'application/json');

    expect(res.status).toBe(ErrorCodes.GENERAL.UNAUTHORIZED.statusCode);
    expect(res.body.message).toBe(ErrorCodes.GENERAL.UNAUTHORIZED.message);
    expect(res.body.code).toBe(ErrorCodes.GENERAL.UNAUTHORIZED.code);
  });

  it('should Send Error | Auth Token Invalid', async () => {
    const res = await request(app)
      .get('/me')
      .set('Accept', 'application/json')
      .set(
        'authorization',
        `Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiJjbWdkMnJyZzMwMDAwdnZjd3BkMGt2cTlpIiwicm9sZSI6Ik1FTUJFUiIsImlhdCI6MTc1OTYzMDg4NiwiZXhwIjoxNzU5NjM0NDg2fQ.YprqYWXU_SPzCjkjaxjn3ccyVlVqmkZH5GjpHHlz6IM`
      );

    expect(res.status).toBe(ErrorCodes.AUTH.INVALID_TOKEN.statusCode);
    expect(res.body.message).toBe(ErrorCodes.AUTH.INVALID_TOKEN.message);
    expect(res.body.code).toBe(ErrorCodes.AUTH.INVALID_TOKEN.code);
  });

  it('should Send Error | Auth Token Expired', async () => {
    const userData = await createTestAccount();
    const userSession = await findUserSession(userData.email);
    const exp = Math.floor(subMinutes(new Date(), 60).getTime() / 1000);

    const payload = {
      iss: env.AUTH_ISSUER,
      aud: env.AUTH_AUDIENCE,
      sid: userSession.id,
      role: 'MEMBER',
      jti: randomUUID(),
      iat: exp - 10,
      nbf: exp - 10,
      token_type: 'normal',
      exp,
    };
    const privateKey = Buffer.from(
      env.JWT_PRIVATE_KEY_PEM_BASE64,
      'base64'
    ).toString('utf8');

    const expiredToken = jwt.sign(payload, privateKey, {
      algorithm: env.JWT_ALG,
      keyid: env.JWT_KID,
      noTimestamp: true,
    });

    const res = await request(app)
      .get('/me')
      .set('Accept', 'application/json')
      .set('authorization', `Bearer ${expiredToken}`);

    expect(res.status).toBe(ErrorCodes.AUTH.TOKEN_EXPIRED.statusCode);
    expect(res.body.message).toBe(ErrorCodes.AUTH.TOKEN_EXPIRED.message);
    expect(res.body.code).toBe(ErrorCodes.AUTH.TOKEN_EXPIRED.code);
  });

  it("should successfully update the user's name when authenticated", async () => {
    const user = await createTestAccount();

    const res = await request(app)
      .patch('/me')
      .set('Accept', 'application/json')
      .set('authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie)
      .send({
        name: 'john',
      });

    expect(res.status).toBe(200);
    expect(res.body.message).toBe('User name Updated successfully');
    expect(res.body.user.name).toBe('john');
  });

  it('should return 401 Unauthorized if no token is provided', async () => {
    const user = await createTestAccount();

    const res = await request(app)
      .patch('/me')
      .set('Accept', 'application/json')
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie)
      .send({
        name: 'john',
      });
    expect(res.status).toBe(ErrorCodes.GENERAL.UNAUTHORIZED.statusCode);
    expect(res.body.message).toBe(ErrorCodes.GENERAL.UNAUTHORIZED.message);
    expect(res.body.code).toBe(ErrorCodes.GENERAL.UNAUTHORIZED.code);
  });
  it('should return 400 Bad Request for invalid data', async () => {
    const user = await createTestAccount();

    const res = await request(app)
      .patch('/me')
      .set('Accept', 'application/json')
      .set('authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie)
      .send({
        name: 'A',
      });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe(
      'Validation error: Name must be at least 2 characters'
    );
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });
  it('should handle an empty request body gracefully', async () => {
    const user = await createTestAccount();

    const res = await request(app)
      .patch('/me')
      .set('Accept', 'application/json')
      .set('authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie)
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.message).toBe(
      'Validation error: At least one field must be provided for update. Available fields: name'
    );
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });
});
