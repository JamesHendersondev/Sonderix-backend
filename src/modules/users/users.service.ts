import ErrorCodes from '@/shared/constants/error-codes';
import AppError from '@/shared/utils/api-error';
import * as usersRepository from '@/modules/users/users.repository';
import { SanitizedUser } from '../auth/auth.types';
import { generateAvatarUploadUrl } from '@/shared/utils/storage';
import { GenerateSignedUploadType } from '@/shared/utils/storage/providers/cloudinary';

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

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      emailVerified: user.emailVerified,
    };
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

const updateUserProfile = async (
  userID: string,
  name: string
): Promise<SanitizedUser> => {
  const updatedUser = await usersRepository.updateUser(userID, {
    name,
  });
  return updatedUser;
};

const generateAvatarUploadUrlService = async (
  userId: string,
  contentType: string,
  fileSize: number
): Promise<GenerateSignedUploadType> => {
  const createUrl = await generateAvatarUploadUrl(
    userId,
    contentType,
    fileSize
  );

  return createUrl;
};

const confirmAvatarUpload = async (
  userId: string,
  fileUrl: string
): Promise<SanitizedUser> => {
  const updateUser = usersRepository.updateUser(userId, {
    avatarUrl: fileUrl,
  });

  return updateUser;
};

export {
  getUserProfile,
  updateUserProfile,
  confirmAvatarUpload,
  generateAvatarUploadUrlService,
};
