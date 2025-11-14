import ErrorCodes from '@/shared/constants/error-codes';
import AppError from '@/shared/utils/api-error';
import type { GenerateSignedUploadType } from '@/shared/utils/storage/providers/cloudinary';
import { generateSignedUploadParams } from '@/shared/utils/storage/providers/cloudinary';

const MAX_AVATAR_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_CLOUDINARY_FORMATS = ['png', 'jpg', 'jpeg'] as const;

const generateAvatarUploadUrl = (
  userId: string,
  contentType: string,
  fileSizeInBytes: number
): GenerateSignedUploadType => {
  const allowedMimeTypes = ['image/jpeg', 'image/jpg', 'image/png'];

  if (!allowedMimeTypes.includes(contentType.toLowerCase())) {
    throw new AppError({
      message: ErrorCodes.VALIDATION.INVALID_IMAGE_FORMAT.message,
      statusCode: ErrorCodes.VALIDATION.INVALID_IMAGE_FORMAT.statusCode,
      isOperational: true,
      code: ErrorCodes.VALIDATION.INVALID_IMAGE_FORMAT.code,
    });
  }

  if (fileSizeInBytes > MAX_AVATAR_SIZE_BYTES) {
    throw new AppError({
      message: ErrorCodes.VALIDATION.FILE_TOO_LARGE.message,
      statusCode: ErrorCodes.VALIDATION.FILE_TOO_LARGE.statusCode,
      isOperational: true,
      code: ErrorCodes.VALIDATION.FILE_TOO_LARGE.code,
    });
  }

  return generateSignedUploadParams(userId, [...ALLOWED_CLOUDINARY_FORMATS]);
};

export {
  ALLOWED_CLOUDINARY_FORMATS,
  generateAvatarUploadUrl,
  MAX_AVATAR_SIZE_BYTES,
};
