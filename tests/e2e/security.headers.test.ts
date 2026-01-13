/* eslint-disable @typescript-eslint/no-unsafe-assignment */
import request from 'supertest';
import { describe, expect, it } from 'vitest';

import app from '@/app';
import { env } from '@/config/env';

const BASE_URL = env.TEST_DEFAULT_BASE_PATH;

describe('JWKS Endpoint', () => {
  it('should return a valid JWKS response', async () => {
    const res = await request(app).get(
      `${BASE_URL}/auth/.well-known/jwks.json`
    );

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('keys');
    expect(Array.isArray(res.body.keys)).toBe(true);
    expect(res.body.keys.length).toBeGreaterThan(0);

    const key = res.body.keys[0];

    // Verify standard JWK properties
    expect(key).toHaveProperty('kty', 'RSA');
    expect(key).toHaveProperty('use', 'sig');
    expect(key).toHaveProperty('alg', env.JWT_ALG);
    expect(key).toHaveProperty('kid', env.JWT_KID);
    expect(key).toHaveProperty('n');
    expect(key).toHaveProperty('e');
  });
});

describe('Security Headers & Middleware', () => {
  it('should apply specific Helmet configurations', async () => {
    const response = await request(app).get(`${BASE_URL}/healthz`);
    const headers = response.headers;

    expect(headers['content-security-policy']).toBeDefined();
    expect(headers['content-security-policy']).toContain("default-src 'self'");
    expect(headers['content-security-policy']).toContain("object-src 'none'");

    expect(headers['x-frame-options']).toBe('DENY');

    expect(headers['strict-transport-security']).toBeDefined();
    expect(headers['strict-transport-security']).toContain('max-age=31536000');
    expect(headers['strict-transport-security']).toContain('includeSubDomains');

    expect(headers['x-powered-by']).toBeUndefined();
  });

  it('should apply standard Helmet default headers', async () => {
    const response = await request(app).get(`${BASE_URL}/healthz`);
    const headers = response.headers;

    expect(headers['x-dns-prefetch-control']).toBe('off');

    expect(headers['x-content-type-options']).toBe('nosniff');

    expect(headers['x-permitted-cross-domain-policies']).toBe('none');

    expect(headers['referrer-policy']).toBe('no-referrer');
  });

  it('should apply CORS headers globally', async () => {
    const clientOrigin = 'http://localhost:3000';

    const response = await request(app)
      .get(`${BASE_URL}/healthz`)
      .set('Origin', clientOrigin);

    const headers = response.headers;

    expect(headers['access-control-allow-origin']).toBe(
      'http://localhost:3000/'
    );
    expect(headers['access-control-allow-credentials']).toBe('true');
  });

  it('should apply Rate Limiting headers globally', async () => {
    const response = await request(app).get(`${BASE_URL}/healthz`);
    const headers = response.headers;

    expect(headers['ratelimit-limit']).toBeDefined();
    expect(headers['ratelimit-remaining']).toBeDefined();
    expect(headers['ratelimit-reset']).toBeDefined();
  });
});
