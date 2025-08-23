import prisma from '@/lib/prisma';
import ErrorCodes from '@/shared/constants/error-codes';
import AppError from '@/shared/utils/api-error';
import { User } from '@prisma/client';

const findById = async (userID: string): Promise<User | null> => {
  try {
    const user = await prisma.user.findUnique({
      where: {
        id: userID,
      },
    });
    if (!user) return null;
    return user;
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
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
      operation: 'Find User By ID',
    });
  }
};

export { findById };
