import { authenticator } from 'otplib';
import createTestAccount from 'tests/helpers/auth.helper';
import { describe, expect, it } from 'vitest';

import validateResponse from '../utils/responseValidate';
import request from '../utils/Wrapper/request';

describe('Test Suite for 2FA Setup', () => {
  it('should successfully set up TOTP for a user', async () => {
    const userData = await createTestAccount();
    const cookieHeader = `${userData.refreshTokenCookie}; ${userData.csrfCookie}`;
    const res = await request('tfa.setup')
      .set('Authorization', userData.accessToken)
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', userData.csrfToken);
    //
    validateResponse(res, 'S-TFA.SETUP_INITIATED');
  });
  it('should successfully enable TOTP for a user', async () => {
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
  });
});
