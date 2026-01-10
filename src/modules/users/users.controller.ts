import type { NextFunction, Request, Response } from 'express';
import { inject, injectable } from 'tsyringe';

import type {
  ConfirmAvatarUploadSchemaType,
  GenerateAvatarUploadUrlSchemaType,
  updateEmailSchemaSchemaType,
  updatePasswordSchemaType,
  updateUserSchemaType,
} from '@/modules/users/users.dto';
import { UserService } from '@/modules/users/users.service';
import type { TypedRequestHandler } from '@/shared/types/express.types';
import { BaseController } from '@/shared/utils/base-controller';

@injectable()
class UsersController extends BaseController {
  constructor(@inject(UserService) private readonly userService: UserService) {
    super();
  }

  public getMe = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = req.user as { userId: string };
      const userProfile = await this.userService.getUserProfile(user.userId);

      this.response(res, 'S-USERS.PROFILE_FETCHED', { user: userProfile });
    } catch (err: unknown) {
      next(err);
    }
  };

  public updateMe: TypedRequestHandler<updateUserSchemaType> = async (
    req,
    res,
    next
  ) => {
    try {
      const user = req.user as { userId: string };
      const { name } = req.body;

      const updatedUser = await this.userService.updateUserProfile(
        user.userId,
        name
      );

      this.response(res, 'S-USERS.PROFILE_UPDATED', { user: updatedUser });
    } catch (err: unknown) {
      next(err);
    }
  };

  public getAvatarUploadUrl: TypedRequestHandler<GenerateAvatarUploadUrlSchemaType> =
    (req, res, next) => {
      try {
        const user = req.user as { userId: string };
        const { contentType, fileSize } = req.body;

        const signedUploadParams =
          this.userService.generateAvatarUploadUrlService(
            user.userId,
            contentType,
            fileSize
          );

        this.response(res, 'S-USERS.AVATAR_UPLOAD_URL_GENERATED', {
          user: signedUploadParams,
        });
      } catch (err: unknown) {
        next(err);
      }
    };

  public confirmAvatarUpload: TypedRequestHandler<ConfirmAvatarUploadSchemaType> =
    async (req, res, next) => {
      try {
        const user = req.user as { userId: string };
        const uploadResult = req.body;

        const updatedUserProfile = await this.userService.confirmAvatarUpload(
          user.userId,
          uploadResult
        );

        this.response(res, 'S-USERS.AVATAR_UPLOAD_CONFIRMED', {
          user: updatedUserProfile,
        });
      } catch (err: unknown) {
        next(err);
      }
    };

  public updatePassword: TypedRequestHandler<updatePasswordSchemaType> = async (
    req,
    res,
    next
  ) => {
    try {
      const user = req.user as { userId: string; sessionID: string };
      const { currentPassword, newPassword } = req.body;

      await this.userService.updatePassword(
        user.userId,
        user.sessionID,
        currentPassword,
        newPassword
      );

      this.response(res, 'S-USERS.PASSWORD_UPDATED');
    } catch (err: unknown) {
      next(err);
    }
  };

  public requestEmailChange: TypedRequestHandler<updateEmailSchemaSchemaType> =
    async (req, res, next) => {
      try {
        const user = req.user as { userId: string };
        const { currentPassword, newEmail } = req.body;

        await this.userService.requestEmailChange(
          user.userId,
          newEmail,
          currentPassword
        );

        this.response(res, 'S-USERS.EMAIL_CHANGE_REQUESTED');
      } catch (err: unknown) {
        next(err);
      }
    };
}

export { UsersController };
