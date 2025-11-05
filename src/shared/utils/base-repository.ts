import { PrismaClient } from '@prisma/client';
import AppError from '@/shared/utils/api-error';
import ErrorCodes from '@/shared/constants/error-codes';

class BaseRepository {
  protected readonly prisma: PrismaClient;

  protected constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  protected async execute<T>({
    fn,
    operation,
  }: {
    fn: (prisma: PrismaClient) => Promise<T>;
    operation: string;
  }): Promise<T> {
    try {
      return await fn(this.prisma);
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
