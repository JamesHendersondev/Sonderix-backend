import request from 'supertest';
import { describe, expect, it } from 'vitest';

import app from '@/app';
import { env } from '@/config/env';

const BASE_URL = env.TEST_DEFAULT_BASE_PATH;

interface Jwk {
  kty: string;
  use: string;
  alg: string;
  kid: string;
  n: string;
  e: string;
}

interface JwksResponse {
  keys: Jwk[];
}

describe('JWKS Endpoint', () => {
  it('should return a valid JWKS response', async () => {
    const res = await request(app).get(
      `${BASE_URL}/auth/.well-known/jwks.json`
    );

    const body = res.body as JwksResponse;

    expect(body).toHaveProperty('keys');
    expect(Array.isArray(body.keys)).toBe(true);
    expect(body.keys.length).toBeGreaterThan(0);

    const key = body.keys[0];
    if (!key) throw new Error('No key found in JWKS');

    // Verify standard JWK properties
    expect(key.kty).toBe('RSA');
    expect(key.use).toBe('sig');
    expect(key.alg).toBe(env.JWT_ALG);
    expect(key.kid).toBe(env.JWT_KID);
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
