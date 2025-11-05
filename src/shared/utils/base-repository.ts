import { PrismaClient } from '@prisma/client';
import AppError from '@/shared/utils/api-error';
import ErrorCodes from '@/shared/constants/error-codes';

abstract class BaseRepository {
  protected readonly prisma: PrismaClient;

  protected constructor(prisma: PrismaClient) {
    this.prisma = prisma;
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
}

export { BaseRepository };
