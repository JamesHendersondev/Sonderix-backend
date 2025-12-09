import emailQueue from '@/lib/queue';
import type { ConfirmAvatarUploadSchemaType } from '@/modules/users/users.dto';
import { userRepository } from '@/modules/users/users.repository';
import ErrorCodes from '@/shared/constants/error-codes';
import AppError from '@/shared/utils/api-error';
import * as passwordUtils from '@/shared/utils/password';
import {
  ALLOWED_CLOUDINARY_FORMATS,
  generateAvatarUploadUrl,
  MAX_AVATAR_SIZE_BYTES,
} from '@/shared/utils/storage';
import type { GenerateSignedUploadType } from '@/shared/utils/storage/providers/cloudinary';
import {
  deleteAsset,
  getAssetDetails,
  verifyUploadResponse,
} from '@/shared/utils/storage/providers/cloudinary';
import * as tokenUtils from '@/shared/utils/verification-token';

import type { SanitizedUserType } from '../types/response.type';
import { userGuardService } from './user-guard.service';

type ConfirmAvatarUploadPayload = ConfirmAvatarUploadSchemaType['body'];

const getUserProfile = async (userId: string): Promise<SanitizedUserType> => {
  try {
    const user = await userGuardService.requireUser({
      userId,
    });

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      emailVerified: user.emailVerified,
      avatarUrl: user.avatarUrl,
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
): Promise<SanitizedUserType> => {
  const updatedUser = await userRepository.updateUser(userID, {
    name,
  });
  return updatedUser;
};

const generateAvatarUploadUrlService = (
  userId: string,
  contentType: string,
  fileSize: number
): GenerateSignedUploadType => {
  const createUrl = generateAvatarUploadUrl(userId, contentType, fileSize);

  return createUrl;
};

const confirmAvatarUpload = async (
  userId: string,
  uploadResult: ConfirmAvatarUploadPayload
): Promise<SanitizedUserType> => {
  const isVerified = verifyUploadResponse(uploadResult);

  if (!isVerified) {
    throw new AppError({
      message: ErrorCodes.USER.AVATAR_INVALID_UPLOAD_SIGNATURE.message,
      statusCode: ErrorCodes.USER.AVATAR_INVALID_UPLOAD_SIGNATURE.statusCode,
      isOperational: true,
      code: ErrorCodes.USER.AVATAR_INVALID_UPLOAD_SIGNATURE.code,
      operation: 'Confirm Avatar Upload',
    });
  }

  const assetDetails = await getAssetDetails(uploadResult.public_id);

  if (
    assetDetails.version !== uploadResult.version ||
    (uploadResult.asset_id && assetDetails.assetId !== uploadResult.asset_id)
  ) {
    throw new AppError({
      message: ErrorCodes.USER.AVATAR_UPLOAD_VERIFICATION_FAILED.message,
      statusCode: ErrorCodes.USER.AVATAR_UPLOAD_VERIFICATION_FAILED.statusCode,
      isOperational: true,
      code: ErrorCodes.USER.AVATAR_UPLOAD_VERIFICATION_FAILED.code,
      operation: 'Confirm Avatar Upload',
    });
  }

  if (assetDetails.bytes > MAX_AVATAR_SIZE_BYTES) {
    await deleteAsset(assetDetails.publicId);
    throw new AppError({
      message: ErrorCodes.USER.AVATAR_FILE_TOO_LARGE.message,
      statusCode: ErrorCodes.USER.AVATAR_FILE_TOO_LARGE.statusCode,
      isOperational: true,
      code: ErrorCodes.USER.AVATAR_FILE_TOO_LARGE.code,
      operation: 'Confirm Avatar Upload',
    });
  }

  const uploadedFormat = assetDetails.format?.toLowerCase();
  const isFormatAllowed =
    typeof uploadedFormat === 'string' &&
    ALLOWED_CLOUDINARY_FORMATS.some((format) => format === uploadedFormat);

  if (!isFormatAllowed) {
    await deleteAsset(assetDetails.publicId);
    throw new AppError({
      message: ErrorCodes.VALIDATION.INVALID_IMAGE_FORMAT.message,
      statusCode: ErrorCodes.VALIDATION.INVALID_IMAGE_FORMAT.statusCode,
      isOperational: true,
      code: ErrorCodes.VALIDATION.INVALID_IMAGE_FORMAT.code,
      operation: 'Confirm Avatar Upload',
    });
  }

  const updatedUser = await userRepository.updateUser(userId, {
    avatarUrl: assetDetails.secureUrl,
  });

  return updatedUser;
};

const updatePassword = async (
  userId: string,
  sessionId: string,
  currentPassword: string,
  newPassword: string
): Promise<void> => {
  try {
    const user = await userGuardService.requireUser({ userId });

    const isValidPassword = await passwordUtils.comparePassword(
      currentPassword,
      user.hashedPassword
    );

    if (!isValidPassword) {
      throw new AppError({
        message: ErrorCodes.AUTH.INVALID_PASSWORD.message,
        statusCode: ErrorCodes.AUTH.INVALID_PASSWORD.statusCode,
        isOperational: true,
        code: ErrorCodes.AUTH.INVALID_PASSWORD.code,
      });
    }

    const newHashedPassword = await passwordUtils.hashPassword(newPassword);

    await userRepository.updateUserPassword(
      userId,
      newHashedPassword,
      sessionId
    );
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

const requestEmailChange = async (
  userId: string,
  newEmail: string,
  currentPassword: string
): Promise<void> => {
  try {
    const user = await userGuardService.requireUser({ userId });

    const isValidPassword = await passwordUtils.comparePassword(
      currentPassword,
      user.hashedPassword
    );

    if (!isValidPassword) {
      throw new AppError({
        message: ErrorCodes.AUTH.INVALID_PASSWORD.message,
        statusCode: ErrorCodes.AUTH.INVALID_PASSWORD.statusCode,
        isOperational: true,
        code: ErrorCodes.AUTH.INVALID_PASSWORD.code,
      });
    }

    const idUserWithEmail = await userRepository.findFullUser({
      email: newEmail,
    });

    if (idUserWithEmail) {
      throw new AppError({
        message: ErrorCodes.USER.USER_ALREADY_EXISTS.message,
        statusCode: ErrorCodes.USER.USER_ALREADY_EXISTS.statusCode,
        isOperational: true,
        code: ErrorCodes.USER.USER_ALREADY_EXISTS.code,
      });
    }

    await userRepository.updateEmailPending(user.id, newEmail);

    const token = tokenUtils.generateToken();
    const hashedToken = tokenUtils.hashToken(token);
    const verificationExpires = new Date(Date.now() + 1000 * 60 * 60 * 24);

    await userRepository.createNewVerificationToken(
      user.id,
      hashedToken,
      verificationExpires,
      'EMAIL_CHANGE_VERIFICATION'
    );

    await emailQueue.add('send-verification-email', {
      email: newEmail,
      name: user.name,
      token: token,
    });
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

export {
  confirmAvatarUpload,
  generateAvatarUploadUrlService,
  getUserProfile,
  requestEmailChange,
  updatePassword,
  updateUserProfile,
};
