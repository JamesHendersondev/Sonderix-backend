import type { PrismaClient } from '@prisma/client';
import type { Redis } from 'ioredis';

import { logger } from '@/lib/logger';
import prisma from '@/lib/prisma';
import redis from '@/lib/redis';
import ErrorCodes from '@/shared/constants/error-codes';
import AppError from '@/shared/utils/api-error';

export type PrismaTransactionClient = Omit<
  PrismaClient,
  '$connect' | '$disconnect' | '$on' | '$transaction' | '$use' | '$extends'
>;

interface CacheOptions {
  key: string;
  ttl?: number;
}

abstract class BaseRepository {
  protected readonly prisma: PrismaClient;
  protected readonly redis: Redis;

  protected constructor(prismaClient?: PrismaClient, redisClient?: Redis) {
    this.prisma = prismaClient ?? prisma;
    this.redis = redisClient ?? redis;
  }

  protected async execute<T>(
    operation: string,
    fn: () => Promise<T>
  ): Promise<T> {
    try {
      return await fn();
    } catch (err: unknown) {
      if (err instanceof AppError) {
        throw err;
      }
      const original = err instanceof Error ? err : new Error(String(err));
      throw new AppError({
        message: ErrorCodes.GENERAL.UNEXPECTED_ERROR.message,
        statusCode: ErrorCodes.GENERAL.UNEXPECTED_ERROR.statusCode,
        isOperational: false,
        originalError: original,
        isUnExpectedError: true,
        operation: `Failed during operation: ${operation}`,
        code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
      });
    }
  }

  protected async getCache<T>(key: string): Promise<T | null> {
    try {
      const cached = await this.redis.get(key);
      if (cached) {
        logger.debug({ key }, 'Cache hit');
        return JSON.parse(cached) as T;
      }
      logger.debug({ key }, 'Cache miss');
      return null;
    } catch (err: unknown) {
      const error = err instanceof Error ? err : new Error(String(err));
      logger.error({ err: error.message, key }, 'Failed to get from cache');
      return null;
    }
  }

  protected async setCache(
    key: string,
    value: unknown,
    ttl: number = 3600
  ): Promise<void> {
    try {
      await this.redis.setex(key, ttl, JSON.stringify(value));
      logger.debug({ key, ttl }, 'Cache set');
    } catch (err: unknown) {
      const error = err instanceof Error ? err : new Error(String(err));
      logger.error({ err: error.message, key }, 'Failed to set cache');
    }
  }

  protected async deleteCache(keyOrPattern: string): Promise<void> {
    try {
      if (keyOrPattern.includes('*')) {
        const keys = await this.redis.keys(keyOrPattern);
        if (keys.length > 0) {
          await this.redis.del(...keys);
          logger.debug(
            { pattern: keyOrPattern, count: keys.length },
            'Cache deleted by pattern'
          );
        }
      } else {
        await this.redis.del(keyOrPattern);
        logger.debug({ key: keyOrPattern }, 'Cache deleted');
      }
    } catch (err: unknown) {
      const error = err instanceof Error ? err : new Error(String(err));
      logger.error(
        { err: error.message, keyOrPattern },
        'Failed to delete cache'
      );
    }
  }
}

export { BaseRepository };
export type { CacheOptions };
