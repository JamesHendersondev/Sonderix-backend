import type { Redis } from 'ioredis';

import { logger } from '@/lib/logger';
import redisClient from '@/lib/redis';

enum CircuitState {
  CLOSED,
  OPEN,
  HALF_OPEN,
}

interface CircuitBreakerOptions {
  failureThreshold: number;
  resetTimeout: number;
}

export class RedisCircuitBreaker {
  private state: CircuitState = CircuitState.CLOSED;
  private failureCount = 0;
  private lastFailureTime = 0;
  private readonly client: Redis;
  private readonly options: CircuitBreakerOptions;

  constructor(
    client: Redis,
    options: CircuitBreakerOptions = {
      failureThreshold: 5,
      resetTimeout: 10000,
    }
  ) {
    this.client = client;
    this.options = options;
  }

  private isOpen(): boolean {
    if (this.state === CircuitState.OPEN) {
      const now = Date.now();
      if (now - this.lastFailureTime > this.options.resetTimeout) {
        this.state = CircuitState.HALF_OPEN;
        logger.info('Redis Circuit Breaker: Entering HALF_OPEN state');
        return false;
      }
      return true;
    }
    return false;
  }

  private handleSuccess() {
    if (this.state === CircuitState.HALF_OPEN) {
      this.state = CircuitState.CLOSED;
      this.failureCount = 0;
      logger.info('Redis Circuit Breaker: Recovered to CLOSED state');
    } else if (this.state === CircuitState.CLOSED) {
      this.failureCount = 0;
    }
  }

  private handleFailure(error: unknown) {
    this.failureCount++;
    this.lastFailureTime = Date.now();

    if (this.state === CircuitState.HALF_OPEN) {
      this.state = CircuitState.OPEN;
      logger.warn(
        'Redis Circuit Breaker: Probe failed, returning to OPEN state'
      );
    } else if (
      this.state === CircuitState.CLOSED &&
      this.failureCount >= this.options.failureThreshold
    ) {
      this.state = CircuitState.OPEN;
      logger.error(
        { error },
        'Redis Circuit Breaker: Threshold exceeded, TRIPPED to OPEN state'
      );
    }
  }
  private async execute<T>(
    commandName: string,
    operation: () => Promise<T>
  ): Promise<T | null> {
    if (this.isOpen()) {
      logger.debug(
        `Redis Circuit Breaker: Fast fail for ${commandName} (Circuit OPEN)`
      );
      return null;
    }

    try {
      const result = await operation();
      this.handleSuccess();
      return result;
    } catch (error) {
      this.handleFailure(error);

      logger.warn(
        { error, command: commandName },
        'Redis command failed, falling back'
      );
      return null;
    }
  }

  public async get(key: string): Promise<string | null> {
    return this.execute('get', async () => this.client.get(key));
  }

  public async set(
    key: string,
    value: string | number | Buffer
  ): Promise<string | null> {
    return this.execute('set', async () => this.client.set(key, value));
  }

  public async setex(
    key: string,
    seconds: number,
    value: string | number | Buffer
  ): Promise<string | null> {
    return this.execute('setex', async () =>
      this.client.setex(key, seconds, value)
    );
  }

  public async del(...keys: string[]): Promise<number | null> {
    if (keys.length === 0) return 0;
    return this.execute('del', async () => this.client.del(...keys));
  }

  public async unlink(...keys: string[]): Promise<number | null> {
    if (keys.length === 0) return 0;
    return this.execute('unlink', async () => this.client.unlink(...keys));
  }

  public async scan(
    cursor: string,
    matchOption: 'MATCH',
    pattern: string,
    countOption: 'COUNT',
    count: number
  ): Promise<[string, string[]] | null> {
    return this.execute('scan', async () =>
      this.client.scan(cursor, matchOption, pattern, countOption, count)
    );
  }

  public async keys(pattern: string): Promise<string[] | null> {
    return this.execute('keys', async () => this.client.keys(pattern));
  }
}

export const redisCircuitBreaker = new RedisCircuitBreaker(redisClient);
