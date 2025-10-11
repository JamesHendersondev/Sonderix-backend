import ErrorCodes from '@/shared/constants/error-codes';
import AppError from '@/shared/utils/api-error';
import * as usersRepository from '@/modules/users/users.repository';
import { SanitizedUser } from '../auth/auth.types';
import {
  generateAvatarUploadUrl,
  MAX_AVATAR_SIZE_BYTES,
  ALLOWED_CLOUDINARY_FORMATS,
} from '@/shared/utils/storage';
import {
  deleteAsset,
  GenerateSignedUploadType,
  verifyUploadResponse,
} from '@/shared/utils/storage/providers/cloudinary';
import type { ConfirmAvatarUploadSchemaType } from './users.dto';

type ConfirmAvatarUploadPayload = ConfirmAvatarUploadSchemaType['body'];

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
  uploadResult: ConfirmAvatarUploadPayload
): Promise<SanitizedUser> => {
  const isVerified = await verifyUploadResponse(uploadResult);

  if (!isVerified) {
    throw new AppError({
      message: 'Invalid upload signature.',
      statusCode: 400,
      isOperational: true,
      code: ErrorCodes.GENERAL.BAD_REQUEST.code,
      operation: 'Confirm Avatar Upload',
    });
  }

  if (uploadResult.bytes > MAX_AVATAR_SIZE_BYTES) {
    await deleteAsset(uploadResult.public_id);
    throw new AppError({
      message: 'File exceeds the 5MB size limit.',
      statusCode: 413,
      isOperational: true,
      code: ErrorCodes.VALIDATION.FILE_TOO_LARGE.code,
      operation: 'Confirm Avatar Upload',
    });
  }

  const uploadedFormat = uploadResult.format?.toLowerCase();
  const isFormatAllowed = uploadedFormat
    ? ALLOWED_CLOUDINARY_FORMATS.includes(
        uploadedFormat as (typeof ALLOWED_CLOUDINARY_FORMATS)[number]
      )
    : false;

  if (!isFormatAllowed) {
    await deleteAsset(uploadResult.public_id);
    throw new AppError({
      message: ErrorCodes.VALIDATION.INVALID_IMAGE_FORMAT.message,
      statusCode: ErrorCodes.VALIDATION.INVALID_IMAGE_FORMAT.statusCode,
      isOperational: true,
      code: ErrorCodes.VALIDATION.INVALID_IMAGE_FORMAT.code,
      operation: 'Confirm Avatar Upload',
    });
  }

  const updatedUser = await usersRepository.updateUser(userId, {
    avatarUrl: uploadResult.secure_url,
  });

  return updatedUser;
};

export {
  getUserProfile,
  updateUserProfile,
  confirmAvatarUpload,
  generateAvatarUploadUrlService,
};
