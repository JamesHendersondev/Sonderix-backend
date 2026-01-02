import type { Response } from 'supertest';
import request from 'supertest';
import createTestAccount, { makeRegisterBody } from 'tests/helpers/auth.helper';
import validateResponse from 'tests/utils/responseValidate';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest';

import app from '@/app';
import { env } from '@/config/env';
import redis from '@/lib/redis';

const originalGlobalPoint = process.env.GLOBAL_POINT;
const originalAuthPoint = process.env.AUTH_POINT;
const originalIdentityPoint = process.env.IDENTITY_POINT;
const originalSensitivePoint = process.env.SENSITIVE_POINT;

const BASE_URL = env.TEST_DEFAULT_BASE_PATH;

const rateLimitHeadersCheck = (response: Response) => {
  expect(response.headers['ratelimit-limit']).toBeDefined();
  expect(response.headers['ratelimit-remaining']).toBe('0');
  expect(response.headers['retry-after']).toBeDefined();
};

describe('Rate Limiting', () => {
  beforeAll(() => {
    console.log('\n========================================');
    console.log('RATE LIMIT TESTS - beforeAll START');
    console.log('========================================');
    console.log('Setting environment variables for rate limits:');
    console.log('  GLOBAL_POINT: 6');
    console.log('  AUTH_POINT: 15');
    console.log('  IDENTITY_POINT: 4');
    console.log('  SENSITIVE_POINT: 3');

    process.env.GLOBAL_POINT = '6';
    process.env.AUTH_POINT = '15';
    process.env.IDENTITY_POINT = '4';
    process.env.SENSITIVE_POINT = '3';

    console.log('Environment variables set successfully');
    console.log('========================================\n');
  });

  beforeEach(async () => {
    console.log('\n----------------------------------------');
    console.log('beforeEach: Starting cleanup');
    console.log('----------------------------------------');
    console.log('Redis status:', redis.status);

    if (redis.status === 'ready') {
      console.log('Searching for rate limit keys pattern: *_tier:*');
      const keys = await redis.keys('*_tier:*');
      console.log(`Found ${keys.length} rate limit keys:`, keys);

      if (keys.length > 0) {
        console.log('Deleting rate limit keys...');
        const result = await redis.del(...keys);
        console.log(`Successfully deleted ${result} keys`);
      } else {
        console.log('No rate limit keys to delete');
      }
    } else {
      console.warn('⚠️ Redis is not ready! Status:', redis.status);
    }

    console.log('beforeEach: Cleanup complete');
    console.log('----------------------------------------\n');
  });

  // Also clean up after each test for safety
  afterEach(async () => {
    console.log('\n~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~');
    console.log('afterEach: Starting cleanup');
    console.log('~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~');
    console.log('Redis status:', redis.status);

    if (redis.status === 'ready') {
      console.log('Searching for rate limit keys pattern: *_tier:*');
      const keys = await redis.keys('*_tier:*');
      console.log(`Found ${keys.length} rate limit keys after test:`, keys);

      if (keys.length > 0) {
        console.log('Deleting rate limit keys...');
        const result = await redis.del(...keys);
        console.log(`Successfully deleted ${result} keys`);
      } else {
        console.log('No rate limit keys to delete');
      }
    } else {
      console.warn('⚠️ Redis is not ready! Status:', redis.status);
    }

    console.log('afterEach: Cleanup complete');
    console.log('~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~\n');
  });

  afterAll(() => {
    console.log('\n========================================');
    console.log('RATE LIMIT TESTS - afterAll START');
    console.log('========================================');
    console.log('Restoring original environment variables...');

    if (originalGlobalPoint !== undefined) {
      process.env.GLOBAL_POINT = originalGlobalPoint;
      console.log(`  Restored GLOBAL_POINT: ${originalGlobalPoint}`);
    } else {
      delete process.env.GLOBAL_POINT;
      console.log('  Deleted GLOBAL_POINT (was undefined)');
    }

    if (originalAuthPoint !== undefined) {
      process.env.AUTH_POINT = originalAuthPoint;
      console.log(`  Restored AUTH_POINT: ${originalAuthPoint}`);
    } else {
      delete process.env.AUTH_POINT;
      console.log('  Deleted AUTH_POINT (was undefined)');
    }

    if (originalIdentityPoint !== undefined) {
      process.env.IDENTITY_POINT = originalIdentityPoint;
      console.log(`  Restored IDENTITY_POINT: ${originalIdentityPoint}`);
    } else {
      delete process.env.IDENTITY_POINT;
      console.log('  Deleted IDENTITY_POINT (was undefined)');
    }

    if (originalSensitivePoint !== undefined) {
      process.env.SENSITIVE_POINT = originalSensitivePoint;
      console.log(`  Restored SENSITIVE_POINT: ${originalSensitivePoint}`);
    } else {
      delete process.env.SENSITIVE_POINT;
      console.log('  Deleted SENSITIVE_POINT (was undefined)');
    }

    console.log('Environment variables restored successfully');
    console.log('========================================\n');
  });

  it('should return 429 after too many requests on Identity route', async () => {
    console.log('\n🧪 TEST 1: Identity Route Rate Limit');
    console.log('=====================================');

    console.log('Step 1: Creating test account...');
    const user = await createTestAccount();
    console.log('✓ Test account created:', {
      email: user.email,
      role: user.role,
      hasAccessToken: !!user.accessToken,
    });

    let recentResponse: Response = {} as Response;

    console.log('\nStep 2: Making requests to /users/me (limit: 4 points)');
    for (let i = 0; i <= 4; i++) {
      console.log(`  Request ${i + 1}/5...`);
      const response = await request(app)
        .get(`${BASE_URL}/users/me`)
        .set('Authorization', `Bearer ${user.accessToken}`);

      console.log(`    Status: ${response.status}`);
      console.log(
        `    RateLimit-Remaining: ${response.headers['ratelimit-remaining']}`
      );
      console.log(
        `    RateLimit-Limit: ${response.headers['ratelimit-limit']}`
      );

      recentResponse = response;
    }

    console.log('\nStep 3: Validating final response...');
    console.log('Expected: RATE_LIMIT_EXCEEDED (429)');
    console.log('Actual status:', recentResponse.status);
    console.log('Actual body:', JSON.stringify(recentResponse.body, null, 2));

    validateResponse(recentResponse, 'E-GENERAL.RATE_LIMIT_EXCEEDED');
    rateLimitHeadersCheck(recentResponse);

    console.log('✅ TEST 1 PASSED\n');
  });

  it('should return 429 after too many requests on Sensitive route', async () => {
    console.log('\n🧪 TEST 2: Sensitive Route Rate Limit');
    console.log('======================================');

    console.log('Step 1: Creating test account...');
    const user = await createTestAccount();
    console.log('✓ Test account created:', {
      email: user.email,
      role: user.role,
      hasAccessToken: !!user.accessToken,
      hasCsrfToken: !!user.csrfToken,
    });

    let recentResponse: Response = {} as Response;

    console.log(
      '\nStep 2: Making requests to /users/me/password (limit: 3 points)'
    );
    for (let i = 0; i <= 3; i++) {
      console.log(`  Request ${i + 1}/4...`);
      const response = await request(app)
        .patch(`${BASE_URL}/users/me/password`)
        .set('Authorization', `Bearer ${user.accessToken}`)
        .set('X-CSRF-Token', user.csrfToken)
        .set('Cookie', user.csrfCookie)
        .send({
          currentPassword: user.password,
          newPassword: '2026NewPass$@530',
        });

      console.log(`    Status: ${response.status}`);
      console.log(
        `    RateLimit-Remaining: ${response.headers['ratelimit-remaining']}`
      );
      console.log(
        `    RateLimit-Limit: ${response.headers['ratelimit-limit']}`
      );

      recentResponse = response;
    }

    console.log('\nStep 3: Validating final response...');
    console.log('Expected: RATE_LIMIT_EXCEEDED (429)');
    console.log('Actual status:', recentResponse.status);
    console.log('Actual body:', JSON.stringify(recentResponse.body, null, 2));

    validateResponse(recentResponse, 'E-GENERAL.RATE_LIMIT_EXCEEDED');
    rateLimitHeadersCheck(recentResponse);

    console.log('✅ TEST 2 PASSED\n');
  });

  it('should return 429 after too many requests on GLOBAL route', async () => {
    console.log('\n🧪 TEST 3: Global Route Rate Limit');
    console.log('===================================');

    let recentResponse: Response = {} as Response;

    console.log('Step 1: Making requests to /health (limit: 6 points)');
    for (let i = 0; i <= 6; i++) {
      console.log(`  Request ${i + 1}/7...`);
      const response = await request(app).get(`${BASE_URL}/health`);

      console.log(`    Status: ${response.status}`);
      console.log(
        `    RateLimit-Remaining: ${response.headers['ratelimit-remaining']}`
      );
      console.log(
        `    RateLimit-Limit: ${response.headers['ratelimit-limit']}`
      );

      recentResponse = response;
    }

    console.log('\nStep 2: Validating final response...');
    console.log('Expected: RATE_LIMIT_EXCEEDED (429)');
    console.log('Actual status:', recentResponse.status);
    console.log('Actual body:', JSON.stringify(recentResponse.body, null, 2));

    validateResponse(recentResponse, 'E-GENERAL.RATE_LIMIT_EXCEEDED');
    rateLimitHeadersCheck(recentResponse);

    console.log('✅ TEST 3 PASSED\n');
  });

  it('should return 429 after too many requests on Auth route', async () => {
    console.log('\n🧪 TEST 4: Auth Route Rate Limit');
    console.log('=================================');

    let recentResponse: Response = {} as Response;

    console.log(
      'Step 1: Making requests to /auth/register (limit: 15 points, but loop: 7)'
    );
    console.log('Note: We loop 7 times to trigger rate limit faster');
    for (let i = 0; i <= 6; i++) {
      const body = makeRegisterBody();
      console.log(`  Request ${i + 1}/7...`);
      console.log(`    Email: ${body.email}`);

      const response = await request(app)
        .post(`${BASE_URL}/auth/register`)
        .send(body);

      console.log(`    Status: ${response.status}`);
      console.log(
        `    RateLimit-Remaining: ${response.headers['ratelimit-remaining']}`
      );
      console.log(
        `    RateLimit-Limit: ${response.headers['ratelimit-limit']}`
      );

      recentResponse = response;
    }

    console.log('\nStep 2: Validating final response...');
    console.log('Expected: RATE_LIMIT_EXCEEDED (429)');
    console.log('Actual status:', recentResponse.status);
    console.log('Actual body:', JSON.stringify(recentResponse.body, null, 2));

    validateResponse(recentResponse, 'E-GENERAL.RATE_LIMIT_EXCEEDED');
    rateLimitHeadersCheck(recentResponse);

    console.log('✅ TEST 4 PASSED\n');
  });
});
