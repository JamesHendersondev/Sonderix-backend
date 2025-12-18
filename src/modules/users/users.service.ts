import emailQueue from '@/lib/queue';
import type { SanitizedUserType } from '@/modules/types/response.type';
import { userGuardService } from '@/modules/users/user-guard.service';
import type { ConfirmAvatarUploadSchemaType } from '@/modules/users/users.dto';
import { userRepository } from '@/modules/users/users.repository';
import ErrorCodes from '@/shared/constants/error-codes';
import AppError from '@/shared/utils/api-error';
import { BaseService } from '@/shared/utils/base-service';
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

type ConfirmAvatarUploadPayload = ConfirmAvatarUploadSchemaType['body'];

class UserService extends BaseService {
  // eslint-disable-next-line @typescript-eslint/no-useless-constructor
  constructor() {
    super();
  }

  async getUserProfile(userId: string): Promise<SanitizedUserType> {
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
        operation: 'UserService.getUserProfile',
      });
    }
  }

  async updateUserProfile(
    userID: string,
    name: string
  ): Promise<SanitizedUserType> {
    const updatedUser = await userRepository.updateUser(userID, {
      name,
    });
    return updatedUser;
  }

  generateAvatarUploadUrlService(
    userId: string,
    contentType: string,
    fileSize: number
  ): GenerateSignedUploadType {
    const createUrl = generateAvatarUploadUrl(userId, contentType, fileSize);
    return createUrl;
  }

  async confirmAvatarUpload(
    userId: string,
    uploadResult: ConfirmAvatarUploadPayload
  ): Promise<SanitizedUserType> {
    const isVerified = verifyUploadResponse(uploadResult);

    if (!isVerified) {
      this.error('E-USER.AVATAR_INVALID_UPLOAD_SIGNATURE');
    }

    const assetDetails = await getAssetDetails(uploadResult.public_id);

    if (
      assetDetails.version !== uploadResult.version ||
      (uploadResult.asset_id && assetDetails.assetId !== uploadResult.asset_id)
    ) {
      this.error('E-USER.AVATAR_UPLOAD_VERIFICATION_FAILED');
    }

    if (assetDetails.bytes > MAX_AVATAR_SIZE_BYTES) {
      await deleteAsset(assetDetails.publicId);
      this.error('E-USER.AVATAR_FILE_TOO_LARGE');
    }

    const uploadedFormat = assetDetails.format?.toLowerCase();
    const isFormatAllowed =
      typeof uploadedFormat === 'string' &&
      ALLOWED_CLOUDINARY_FORMATS.some((format) => format === uploadedFormat);

    if (!isFormatAllowed) {
      await deleteAsset(assetDetails.publicId);
      this.error('E-VALIDATION.INVALID_IMAGE_FORMAT');
    }

    const updatedUser = await userRepository.updateUser(userId, {
      avatarUrl: assetDetails.secureUrl,
    });

    return updatedUser;
  }

  async updatePassword(
    userId: string,
    sessionId: string,
    currentPassword: string,
    newPassword: string
  ): Promise<void> {
    try {
      const user = await userGuardService.requireUser({ userId });

      const isValidPassword = await passwordUtils.comparePassword(
        currentPassword,
        user.hashedPassword
      );

      if (!isValidPassword) {
        this.error('E-AUTH.INVALID_PASSWORD');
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
        operation: 'UserService.updatePassword',
      });
    }
  }

  async requestEmailChange(
    userId: string,
    newEmail: string,
    currentPassword: string
  ): Promise<void> {
    try {
      const user = await userGuardService.requireUser({ userId });

      const isValidPassword = await passwordUtils.comparePassword(
        currentPassword,
        user.hashedPassword
      );

      if (!isValidPassword) {
        this.error('E-AUTH.INVALID_PASSWORD');
      }

      const idUserWithEmail = await userRepository.findFullUser({
        email: newEmail,
      });

      if (idUserWithEmail) {
        this.error('E-USER.USER_ALREADY_EXISTS');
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
        operation: 'UserService.requestEmailChange',
      });
    }
  }
}

const userService = new UserService();

export { userService };
