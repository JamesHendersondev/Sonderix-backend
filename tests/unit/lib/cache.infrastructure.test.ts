import type { Redis } from 'ioredis';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const redisMock = vi.hoisted(() => ({
  get: vi.fn(),
  set: vi.fn(),
  setex: vi.fn(),
  del: vi.fn(),
  unlink: vi.fn(),
  scan: vi.fn(),
  keys: vi.fn(),
}));

vi.mock('@/lib/redis', () => ({
  default: redisMock,
}));

vi.mock('@/lib/logger', () => ({
  logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  },
}));

import { RedisCircuitBreaker } from '@/lib/circuit-breaker';

describe('Cache Infrastructure Unit Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('RedisCircuitBreaker', () => {
    it('should allow calls when CLOSED', async () => {
      const breaker = new RedisCircuitBreaker(redisMock as unknown as Redis, {
        failureThreshold: 3,
        resetTimeout: 1000,
      });

      redisMock.get.mockResolvedValue('value');

      const result = await breaker.get('key');

      expect(result).toBe('value');
      expect(redisMock.get).toHaveBeenCalledTimes(1);
    });

    it('should trip to OPEN after failure threshold is reached', async () => {
      const breaker = new RedisCircuitBreaker(redisMock as unknown as Redis, {
        failureThreshold: 2,
        resetTimeout: 1000,
      });

      redisMock.get.mockRejectedValue(new Error('Redis Down'));

      await breaker.get('key');
      await breaker.get('key');

      redisMock.get.mockClear();
      const result = await breaker.get('key');

      expect(result).toBeNull();
      expect(redisMock.get).not.toHaveBeenCalled();
    });

    it('should transition to HALF_OPEN after timeout', async () => {
      const breaker = new RedisCircuitBreaker(redisMock as unknown as Redis, {
        failureThreshold: 1,
        resetTimeout: 1000,
      });

      redisMock.get.mockRejectedValue(new Error('Fail'));
      await breaker.get('key');

      vi.advanceTimersByTime(1100);

      redisMock.get.mockResolvedValue('success');
      const result = await breaker.get('key');

      expect(result).toBe('success');
      expect(redisMock.get).toHaveBeenCalledTimes(2);
    });

    it('should close circuit after successful HALF_OPEN probe', async () => {
      const breaker = new RedisCircuitBreaker(redisMock as unknown as Redis, {
        failureThreshold: 1,
        resetTimeout: 1000,
      });

      redisMock.get.mockRejectedValue(new Error('Fail'));
      await breaker.get('key');

      vi.advanceTimersByTime(1100);

      redisMock.get.mockResolvedValue('success');
      await breaker.get('key');

      await breaker.get('key');
      expect(redisMock.get).toHaveBeenCalledTimes(3);
    });
  });
});
