import createTestAccount from 'tests/helpers/auth.helper';
import validateResponse from 'tests/utils/responseValidate';
import { describe, it } from 'vitest';

import request from '../utils/Wrapper/request';

describe('Test Suite for Admin User Listing', () => {
  it('should allow an ADMIN user to list all users', async () => {
    await createTestAccount();
    const admin = await createTestAccount('ADMIN');

    const res = await request('admin.listUsers')
      .set('Authorization', admin.accessToken)
      .set('Cookie', admin.refreshTokenCookie);

    validateResponse(res, 'S-ADMIN.USERS_LISTED');
  });
  it('should return 403 Forbidden for a MEMBER user', async () => {
    await createTestAccount();
    const user_2 = await createTestAccount('MEMBER');

    const res = await request('admin.listUsers')
      .set('Authorization', user_2.accessToken)
      .set('Cookie', user_2.refreshTokenCookie);

    validateResponse(res, 'E-GENERAL.FORBIDDEN');
  });
});
