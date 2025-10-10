import { hmacHash } from '@/shared/utils/crypto';
import { describe, expect, it } from 'vitest';

describe('Test Suite for HMAC functions', () => {
  it('Test that `hmacHash` produces a consistent hash for the same input', async () => {
    const input = 'test-1';

    const results = Array.from({ length: 5 }, () => hmacHash(input));

    results.forEach((result) => {
      expect(result).toBe(results[0]);
    });
  });
});
