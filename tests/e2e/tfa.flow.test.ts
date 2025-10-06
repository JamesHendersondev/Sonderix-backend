import getAuthAgent from 'tests/helpers/auth.helper';
import { describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '@/app';
import { env } from '@/config/env';

describe('Test Suite for 2FA Setup', () => {
  it('should successfully set up and enable TOTP for a user', async () => {
    const userData = await getAuthAgent();
    const res = await request(app)
      .post('/tfa/setup')
      .set('Accept', 'application/json')
      .set('authorization', `Bearer ${userData.accessToken}`)
      .set('Cookie', userData.refreshTokenCookie);

    expect(res.status).toBe(200);
    expect(res.body.message).toBe(
      'Two-factor authentication setup initiated. Please scan the QR code and verify.'
    );
    expect(res.body.qrCodeURL).toBeDefined();
    expect(res.body.manualEntryCode).toBeDefined();
  });
});
