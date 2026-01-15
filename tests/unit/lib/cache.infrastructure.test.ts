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
import { CacheService } from '@/shared/services/cache.service';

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

  describe('CacheService (Singleflight)', () => {
    beforeEach(() => {
      vi.useRealTimers();
    });

    it('should coalesce concurrent requests for the same key', async () => {
      const cacheService = new CacheService();

      const fetcher = vi.fn().mockImplementation(async () => {
        await new Promise((resolve) => setTimeout(resolve, 50));
        return { data: 'db-result' };
      });

      redisMock.get.mockResolvedValue(null);

      const promises = Array.from({ length: 5 }).map(async () => {
        return cacheService.getOrSet('concurrent-key', 60, fetcher);
      });

      const results = await Promise.all(promises);

      results.forEach((res) => {
        expect(res).toEqual({ data: 'db-result' });
      });

      expect(fetcher).toHaveBeenCalledTimes(1);

      expect(redisMock.setex).toHaveBeenCalledWith(
        'concurrent-key',
        60,
        JSON.stringify({ data: 'db-result' })
      );
    });

    it('should return cached value if available', async () => {
      const cacheService = new CacheService();
      const fetcher = vi.fn();

      redisMock.get.mockResolvedValue(JSON.stringify({ cached: true }));

      const result = await cacheService.getOrSet('cached-key', 60, fetcher);

      expect(result).toEqual({ cached: true });
      expect(fetcher).not.toHaveBeenCalled();
    });

    it('should handle fetcher errors gracefully', async () => {
      const cacheService = new CacheService();
      const fetcher = vi.fn().mockRejectedValue(new Error('DB Error'));

      redisMock.get.mockResolvedValue(null);

      await expect(
        cacheService.getOrSet('error-key', 60, fetcher)
      ).rejects.toThrow('DB Error');

      fetcher.mockResolvedValue('success');
      const result = await cacheService.getOrSet('error-key', 60, fetcher);
      expect(result).toBe('success');
    });
  });
});
