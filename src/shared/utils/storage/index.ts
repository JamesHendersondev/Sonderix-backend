import ErrorCodes from '@/shared/constants/error-codes';
import AppError from '../api-error';
import {
  generateSignedUploadParams,
  GenerateSignedUploadType,
} from './providers/cloudinary';

const generateAvatarUploadUrl = async (
  userId: string,
  contentType: string,
  fileSizeInMb: number
): Promise<GenerateSignedUploadType> => {
  const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png'];
  const sizeLimit = 5 * 1024 * 1024;

  if (!allowedTypes.includes(contentType.toLowerCase())) {
    throw new AppError({
      message: ErrorCodes.VALIDATION.INVALID_IMAGE_FORMAT.message,
      statusCode: ErrorCodes.VALIDATION.INVALID_IMAGE_FORMAT.statusCode,
      isOperational: true,
      code: ErrorCodes.VALIDATION.INVALID_IMAGE_FORMAT.code,
    });
  }
  if (fileSizeInMb > sizeLimit) {
    throw new AppError({
      message: ErrorCodes.VALIDATION.FILE_TOO_LARGE.message,
      statusCode: ErrorCodes.VALIDATION.FILE_TOO_LARGE.statusCode,
      isOperational: true,
      code: ErrorCodes.VALIDATION.FILE_TOO_LARGE.code,
    });
  }

  const path = await generateSignedUploadParams(userId);

  return path;
};

export { generateAvatarUploadUrl };
