import bcrypt from 'bcrypt';
import AppError from './api-error';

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
      message: 'Failed to hash password',
      statusCode: 500,
      isOperational: false,
      originalError: original,
      isUnExpectedError: true,
      code: 'UNEXPECTED_ERROR',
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
      message: 'Failed to compare the Password',
      statusCode: 500,
      isOperational: false,
      originalError: original,
      isUnExpectedError: true,
      code: 'UNEXPECTED_ERROR',
    });
  }
};

export { hashPassword, comparePassword };
