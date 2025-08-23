import ErrorCodes from '@/shared/constants/error-codes';
import AppError from '@/shared/utils/api-error';
import * as usersRepository from '@/modules/users/users.repository';
import { SanitizedUser } from '../auth/auth.types';

const getUserProfile = async (userID: string): Promise<SanitizedUser> => {
  try {
    const user = await usersRepository.findById(userID);

    if (!user) {
      throw new AppError({
        message: ErrorCodes.USER.USER_NOT_FOUND.message,
        statusCode: ErrorCodes.USER.USER_NOT_FOUND.statusCode,
        isOperational: true,
        code: ErrorCodes.USER.USER_NOT_FOUND.code,
      });
    }

    const { hashedPassword, ...userWithoutPassword } = user;
    return userWithoutPassword as SanitizedUser;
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
      operation: 'Get User Profile',
    });
  }
};

export { getUserProfile };
