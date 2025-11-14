import { authenticator } from 'otplib';
import request from 'supertest';
import createTestAccount from 'tests/helpers/auth.helper';
import { describe, expect, it } from 'vitest';

import app from '@/app';

describe('Test Suite for 2FA Setup', () => {
  it('should successfully set up TOTP for a user', async () => {
    const userData = await createTestAccount();
    const cookieHeader = `${userData.refreshTokenCookie}; ${userData.csrfCookie}`;
    const res = await request(app)
      .post('/api/v1/auth//tfa/setup')
      .set('Accept', 'application/json')
      .set('authorization', `Bearer ${userData.accessToken}`)
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', userData.csrfToken);
    //
    expect(res.status).toBe(200);
    expect(res.body.message).toBe(
      'Two-factor authentication setup initiated. Please scan the QR code and verify.'
    );
    expect(res.body.qrCodeURL).toBeDefined();
    expect(res.body.manualEntryCode).toBeDefined();
  });
  it('should successfully enable TOTP for a user', async () => {
    const userData = await createTestAccount();
    const cookieHeader = `${userData.refreshTokenCookie}; ${userData.csrfCookie}`;
    const res = await request(app)
      .post('/api/v1/auth//tfa/setup')
      .set('Accept', 'application/json')
      .set('authorization', `Bearer ${userData.accessToken}`)
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', userData.csrfToken);

    expect(res.status).toBe(200);
    expect(res.body.message).toBe(
      'Two-factor authentication setup initiated. Please scan the QR code and verify.'
    );
    expect(res.body.qrCodeURL).toBeDefined();
    expect(res.body.manualEntryCode).toBeDefined();

    //--

    const secret = res.body.manualEntryCode as string;
    const token = authenticator.generate(secret);

    const res_2 = await request(app)
      .post('/tfa/enable')
      .set('Accept', 'application/json')
      .set('authorization', `Bearer ${userData.accessToken}`)
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', userData.csrfToken)
      .send({
        token: token,
      });

    expect(res_2.status).toBe(200);
    expect(res_2.body.message).toBe(
      'Two-factor authentication has been enabled successfully'
    );
    expect(res_2.body.recoveryCodes).toBeDefined();
    expect(Array.isArray(res_2.body.recoveryCodes)).toBe(true);
    expect(res_2.body.recoveryCodes.length).toBe(8);
  });
});
