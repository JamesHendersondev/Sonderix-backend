import request from 'supertest';
import createTestAccount from 'tests/helpers/auth.helper';
import { describe, expect, it } from 'vitest';

import app from '@/app';
import ErrorCodes from '@/shared/constants/error-codes';

describe('Test Suite for Admin User Listing', () => {
  it('should allow an ADMIN user to list all users', async () => {
    await createTestAccount();
    const admin = await createTestAccount('ADMIN');

    const res = await request(app)
      .get('/api/v1/admin/users')
      .set('Accept', 'application/json')
      .set('authorization', `Bearer ${admin.accessToken}`)
      .set('Cookie', admin.refreshTokenCookie);

    expect(res.status).toBe(200);
    expect(res.body.data).toBeDefined();
  });
  it('should return 403 Forbidden for a MEMBER user', async () => {
    await createTestAccount();
    const user_2 = await createTestAccount('MEMBER');

    const res = await request(app)
      .get('/api/v1/admin/users')
      .set('Accept', 'application/json')
      .set('authorization', `Bearer ${user_2.accessToken}`)
      .set('Cookie', user_2.refreshTokenCookie);

    expect(res.status).toBe(ErrorCodes.GENERAL.FORBIDDEN.statusCode);
    expect(res.body.message).toBe(ErrorCodes.GENERAL.FORBIDDEN.message);
    expect(res.body.code).toBe(ErrorCodes.GENERAL.FORBIDDEN.code);
  });
});
