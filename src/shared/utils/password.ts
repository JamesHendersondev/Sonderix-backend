import bcrypt from 'bcrypt';

import ErrorCodes from '@/shared/constants/error-codes';
import AppError from '@/shared/utils/api-error';

const saltRounds = 12;

const hashPassword = async (plainPassword: string): Promise<string> => {
  try {
    return await bcrypt.hash(plainPassword, saltRounds);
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
      operation: 'Hashing The password via Bcrypt',
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
    });
  }
};

const comparePassword = async (
  plainPassword: string,
  hashedPassword: string
): Promise<boolean> => {
  try {
    return await bcrypt.compare(plainPassword, hashedPassword);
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
      operation: 'Comparing The password via Bcrypt',
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
    });
  }
};

export { comparePassword, hashPassword };
