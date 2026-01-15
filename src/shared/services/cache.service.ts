import { singleton } from 'tsyringe';

import { redisCircuitBreaker } from '@/lib/circuit-breaker';
import { logger } from '@/lib/logger';

@singleton()
export class CacheService {
  private inflightRequests = new Map<string, Promise<unknown>>();

  async getOrSet<T>(
    key: string,
    ttlSeconds: number,
    fetcher: () => Promise<T>
  ): Promise<T> {
    try {
      const cached = await redisCircuitBreaker.get(key);
      if (cached) {
        return JSON.parse(cached) as T;
      }
    } catch (error) {
      logger.warn(
        { error, key },
        'Error reading from cache, proceeding to fetcher'
      );
    }

    if (this.inflightRequests.has(key)) {
      logger.debug(
        { key },
        'Cache stampede prevented: Joining in-flight request'
      );

      return this.inflightRequests.get(key) as Promise<T>;
    }

    const promise = (async () => {
      try {
        const result = await fetcher();

        if (result !== null && result !== undefined) {
          await redisCircuitBreaker.setex(
            key,
            ttlSeconds,
            JSON.stringify(result)
          );
        }

        return result;
      } catch (error) {
        logger.error({ error, key }, 'Error in cache fetcher');
        throw error;
      } finally {
        this.inflightRequests.delete(key);
      }
    })();

    this.inflightRequests.set(key, promise);

    return promise;
  }

  async delete(keyOrPattern: string): Promise<void> {
    if (keyOrPattern.includes('*')) {
      let cursor = '0';
      do {
        const result = await redisCircuitBreaker.scan(
          cursor,
          'MATCH',
          keyOrPattern,
          'COUNT',
          100
        );

        if (!result) break;

        const [nextCursor, keys] = result;
        cursor = nextCursor;

        if (keys.length > 0) {
          await redisCircuitBreaker.unlink(...keys);
        }
      } while (cursor !== '0');
    } else {
      await redisCircuitBreaker.unlink(keyOrPattern);
    }
  }
}
