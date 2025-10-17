import ErrorCodes from '@/shared/constants/error-codes';
import AppError from '@/shared/utils/api-error';
import * as usersRepository from '@/modules/users/users.repository';
import { SanitizedUser } from '../auth/auth.types';
import * as passwordUtils from '@/shared/utils/password';
import {
  generateAvatarUploadUrl,
  MAX_AVATAR_SIZE_BYTES,
  ALLOWED_CLOUDINARY_FORMATS,
} from '@/shared/utils/storage';
import {
  deleteAsset,
  GenerateSignedUploadType,
  verifyUploadResponse,
  getAssetDetails,
} from '@/shared/utils/storage/providers/cloudinary';
import type { ConfirmAvatarUploadSchemaType } from './users.dto';
import * as authRepository from '@/modules/auth/auth.repository';
import * as tokenUtils from '@/shared/utils/verification-token';
import emailQueue from '@/lib/queue';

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

  const assetDetails = await getAssetDetails(uploadResult.public_id);

  if (assetDetails.version !== Number(uploadResult.version)) {
    throw new AppError({
      message: 'Upload verification failed.',
      statusCode: 400,
      isOperational: true,
      code: ErrorCodes.GENERAL.BAD_REQUEST.code,
      operation: 'Confirm Avatar Upload',
    });
  }

  if (uploadResult.asset_id && assetDetails.assetId !== uploadResult.asset_id) {
    throw new AppError({
      message: 'Upload verification failed.',
      statusCode: 400,
      isOperational: true,
      code: ErrorCodes.GENERAL.BAD_REQUEST.code,
      operation: 'Confirm Avatar Upload',
    });
  }

  if (assetDetails.bytes > MAX_AVATAR_SIZE_BYTES) {
    await deleteAsset(assetDetails.publicId);
    throw new AppError({
      message: 'File exceeds the 5MB size limit.',
      statusCode: 413,
      isOperational: true,
      code: ErrorCodes.VALIDATION.FILE_TOO_LARGE.code,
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

  const updatedUser = await usersRepository.updateUser(userId, {
    avatarUrl: assetDetails.secureUrl,
  });

  return updatedUser;
};

const updatePassword = async (
  userID: string,
  sessionId: string,
  currentPassword: string,
  newPassword: string
): Promise<void> => {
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

    await usersRepository.updateUserPassword(userID, newHashedPassword);
    await authRepository.deleteAllUserSessionsExceptCurrent(userID, sessionId);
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
  userID: string,
  newEmail: string,
  currentPassword: string
): Promise<void> => {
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

    const idUserWithEmail =
      await usersRepository.findEmailAlreadyUsed(newEmail);

    if (idUserWithEmail) {
      throw new AppError({
        message: ErrorCodes.USER.USER_ALREADY_EXISTS.message,
        statusCode: ErrorCodes.USER.USER_ALREADY_EXISTS.statusCode,
        isOperational: true,
        code: ErrorCodes.USER.USER_ALREADY_EXISTS.code,
      });
    }

    await usersRepository.updateEmailPending(user.id, newEmail);

    const token = tokenUtils.generateToken();
    const hashedToken = tokenUtils.hashToken(token);
    const verificationExpires = new Date(Date.now() + 1000 * 60 * 60 * 24);

    await usersRepository.createNewVerificationToken(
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
  getUserProfile,
  updateUserProfile,
  confirmAvatarUpload,
  generateAvatarUploadUrlService,
  updatePassword,
  requestEmailChange,
};
