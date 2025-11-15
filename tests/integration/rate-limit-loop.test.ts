import request from 'tests/utils/Wrapper/request';
import { describe, expect, it } from 'vitest';

import ErrorCodes from '@/shared/constants/error-codes';

describe('Rate Limiting on Login', () => {
  it('should return 429 after too many requests auth Route', async () => {
    const MAX_REQUESTS = 10;
    let lastResponse;

    for (let i = 0; i < MAX_REQUESTS + 1; i++) {
      lastResponse = await request('auth.sessions');
    }

    expect(lastResponse?.status).toBe(
      ErrorCodes.GENERAL.AUTH_LIMIT_EXCEEDED.statusCode
    );
    expect(lastResponse?.body.message).toBe(
      ErrorCodes.GENERAL.AUTH_LIMIT_EXCEEDED.message
    );
    expect(lastResponse?.body.code).toBe(
      ErrorCodes.GENERAL.AUTH_LIMIT_EXCEEDED.code
    );
  });
  it('should return 429 after too many requests Other Routes', async () => {
    const MAX_REQUESTS = 100;
    let lastResponse;

    for (let i = 0; i < MAX_REQUESTS + 1; i++) {
      lastResponse = await request('users.me');
    }

    expect(lastResponse?.status).toBe(
      ErrorCodes.GENERAL.API_LIMIT_EXCEEDED.statusCode
    );
    expect(lastResponse?.body.message).toBe(
      ErrorCodes.GENERAL.API_LIMIT_EXCEEDED.message
    );
    expect(lastResponse?.body.code).toBe(
      ErrorCodes.GENERAL.API_LIMIT_EXCEEDED.code
    );
  });
});
