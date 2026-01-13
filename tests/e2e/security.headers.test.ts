import request from 'supertest';
import { describe, expect, it } from 'vitest';

import app from '@/app';
import { env } from '@/config/env';

const BASE_URL = env.TEST_DEFAULT_BASE_PATH;

describe('Security Headers (Helmet)', () => {
  it('should set strict security headers', async () => {
    const response = await request(app).get(`${BASE_URL}/healthz`);

    const headers = response.headers;

    expect(headers['content-security-policy']).toBeDefined();
    expect(headers['content-security-policy']).toContain("default-src 'self'");

    expect(headers['x-frame-options']).toBe('DENY');

    expect(headers['strict-transport-security']).toBeDefined();

    expect(headers['x-powered-by']).toBeUndefined();
  });
});
