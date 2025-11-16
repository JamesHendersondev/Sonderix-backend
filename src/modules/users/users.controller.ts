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
import sendResponse from '@/shared/utils/response.util';

const getMe = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user.userId;

    const user = await usersService.getUserProfile(userId);

    sendResponse(res, 'S-USERS.PROFILE_FETCHED', { user: user });
  } catch (err: unknown) {
    next(err);
  }
};

const updateMe: TypedRequestHandler<updateUserSchemaType> = async (
  req,
  res,
  next
) => {
  try {
    const userid = req.user.userId;
    const { name } = req.body;

    const updatedUser = await usersService.updateUserProfile(userid, name);

    sendResponse(res, 'S-USERS.PROFILE_UPDATED', { user: updatedUser });
  } catch (err: unknown) {
    next(err);
  }
};

const getAvatarUploadUrl: TypedRequestHandler<
  GenerateAvatarUploadUrlSchemaType
> = (req, res, next) => {
  try {
    const userId = req.user.userId;
    const { contentType, fileSize } = req.body;

    const signedUploadParams = usersService.generateAvatarUploadUrlService(
      userId,
      contentType,
      fileSize
    );

    sendResponse(res, 'S-USERS.AVATAR_UPLOAD_URL_GENERATED', {
      user: signedUploadParams,
    });
  } catch (err: unknown) {
    next(err);
  }
};

const confirmAvatarUpload: TypedRequestHandler<
  ConfirmAvatarUploadSchemaType
> = async (req, res, next) => {
  try {
    const userId = req.user.userId;
    const uploadResult = req.body;

    const updatedUserProfile = await usersService.confirmAvatarUpload(
      userId,
      uploadResult
    );

    sendResponse(res, 'S-USERS.AVATAR_UPLOAD_CONFIRMED', {
      user: updatedUserProfile,
    });
  } catch (err: unknown) {
    next(err);
  }
};

const updatePassword: TypedRequestHandler<updatePasswordSchemaType> = async (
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

    sendResponse(res, 'S-USERS.PASSWORD_UPDATED');
  } catch (err: unknown) {
    next(err);
  }
};

const requestEmailChange: TypedRequestHandler<
  updateEmailSchemaSchemaType
> = async (req, res, next) => {
  try {
    const { userId } = req.user;
    const { currentPassword, newEmail } = req.body;

    await usersService.requestEmailChange(userId, newEmail, currentPassword);

    sendResponse(res, 'S-USERS.EMAIL_CHANGE_REQUESTED');
  } catch (err: unknown) {
    next(err);
  }
};

export {
  confirmAvatarUpload,
  getAvatarUploadUrl,
  getMe,
  requestEmailChange,
  updateMe,
  updatePassword,
};
