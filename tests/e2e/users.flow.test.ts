import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../src/app';
import type { SanitizedUser } from '@/modules/auth/auth.types';
import getAuthAgent from 'tests/helpers/auth.helper';
import ErrorCodes from '@/shared/constants/error-codes';
import jwt from 'jsonwebtoken';
import { DecodedUserPayload } from '@/@types/express';
import { env } from '@/config/env';

describe('User Data Retrieval | GET /me', () => {
  it('should successfully fetch the authenticated user profile', async () => {
    const userData = await getAuthAgent();

    const res = await request(app)
      .get('/me')
      .set('Accept', 'application/json')
      .set('authorization', `Bearer ${userData.accessToken}`);

    const userFetchedData: SanitizedUser = res.body.user;
    expect(res.status).toBe(200);
    expect(res.body.user).toBeDefined();

    if (
      !userFetchedData.createdAt ||
      !userFetchedData.email ||
      !userFetchedData.id ||
      !userFetchedData.role ||
      !userFetchedData.updatedAt
    ) {
      throw Error('Missing or invalid fields in userData object');
    }
  });

  it('should Send Error | Auth Header Missing', async () => {
    const res = await request(app).get('/me').set('Accept', 'application/json');

    expect(res.status).toBe(ErrorCodes.AUTH.MISSING_AUTH_HEADER.statusCode);
    expect(res.body.message).toBe(ErrorCodes.AUTH.MISSING_AUTH_HEADER.message);
    expect(res.body.code).toBe(ErrorCodes.AUTH.MISSING_AUTH_HEADER.code);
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

  // it('should Send Error | Auth Token Expired', async () => {
  //   const userData = await getAuthAgent();
  //
  //   const data: DecodedUserPayload = {
  //     userId: userData.userId,
  //     role: 'MEMBER',
  //   };
  //
  //   const secret = env.JWT_SECRET!;
  //
  //   const payload = {
  //     ...data,
  //     exp: Math.floor(Date.now() / 1000) - 60,
  //   };
  //
  //   const expiredToken = jwt.sign(payload, secret);
  //
  //   const res = await request(app)
  //     .get('/me')
  //     .set('Accept', 'application/json')
  //     .set('authorization', `Bearer ${expiredToken}`);
  //
  //   expect(res.status).toBe(ErrorCodes.AUTH.TOKEN_EXPIRED.statusCode);
  //   expect(res.body.message).toBe(ErrorCodes.AUTH.TOKEN_EXPIRED.message);
  //   expect(res.body.code).toBe(ErrorCodes.AUTH.TOKEN_EXPIRED.code);
  // });
});
