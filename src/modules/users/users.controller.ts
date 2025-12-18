import type { NextFunction, Request, Response } from 'express';

import type {
  ConfirmAvatarUploadSchemaType,
  GenerateAvatarUploadUrlSchemaType,
  updateEmailSchemaSchemaType,
  updatePasswordSchemaType,
  updateUserSchemaType,
} from '@/modules/users/users.dto';
import * as usersService from '@/modules/users/users.service';
import type { TypedRequestHandler } from '@/shared/types/express.types';
import { BaseController } from '@/shared/utils/base-controller';

class UsersController extends BaseController {
  // eslint-disable-next-line @typescript-eslint/no-useless-constructor
  constructor() {
    super();
  }

  public getMe = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user.userId;

      const user = await usersService.getUserProfile(userId);

      this.response(res, 'S-USERS.PROFILE_FETCHED', { user });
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
      const userid = req.user.userId;
      const { name } = req.body;

      const updatedUser = await usersService.updateUserProfile(userid, name);

      this.response(res, 'S-USERS.PROFILE_UPDATED', { user: updatedUser });
    } catch (err: unknown) {
      next(err);
    }
  };

  public getAvatarUploadUrl: TypedRequestHandler<GenerateAvatarUploadUrlSchemaType> =
    (req, res, next) => {
      try {
        const userId = req.user.userId;
        const { contentType, fileSize } = req.body;

        const signedUploadParams = usersService.generateAvatarUploadUrlService(
          userId,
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
        const userId = req.user.userId;
        const uploadResult = req.body;

        const updatedUserProfile = await usersService.confirmAvatarUpload(
          userId,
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
      const { sessionID, userId } = req.user;
      const { currentPassword, newPassword } = req.body;

      await usersService.updatePassword(
        userId,
        sessionID,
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
        const { userId } = req.user;
        const { currentPassword, newEmail } = req.body;

        await usersService.requestEmailChange(
          userId,
          newEmail,
          currentPassword
        );

        this.response(res, 'S-USERS.EMAIL_CHANGE_REQUESTED');
      } catch (err: unknown) {
        next(err);
      }
    };
}

const usersController = new UsersController();

export { usersController };
