import { NextFunction, Request, Response } from 'express';
import * as usersService from '@/modules/users/users.service';
import {
  ConfirmAvatarUploadSchemaType,
  GenerateAvatarUploadUrlSchemaType,
  updateUserSchemaType,
  updatePasswordSchemaType,
  updateEmailSchemaSchemaType,
} from './users.dto';
import { TypedRequestHandler } from '@/shared/types/express.types';

const getMe = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user.userId;

    const user = await usersService.getUserProfile(userId);

    res.status(200).json({
      message: 'User data retrieved successfully',
      user,
    });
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

    res.status(200).json({
      message: 'User name Updated successfully',
      user: updatedUser,
    });
  } catch (err: unknown) {
    next(err);
  }
};

const getAvatarUploadUrl: TypedRequestHandler<
  GenerateAvatarUploadUrlSchemaType
> = async (req, res, next) => {
  try {
    const userId = req.user.userId;
    const { contentType, fileSize } = req.body;

    const signedUploadParams =
      await usersService.generateAvatarUploadUrlService(
        userId,
        contentType,
        fileSize
      );

    res.status(200).json(signedUploadParams);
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

    res.status(200).json(updatedUserProfile);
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

    res.status(200).json({ message: 'Password updated successfully.' });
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

    const userService = await usersService.requestEmailChange(
      userId,
      newEmail,
      currentPassword
    );

    res
      .status(200)
      .json({ message: 'Verification email sent to new address.' });
  } catch (err: unknown) {
    next(err);
  }
};

export {
  getMe,
  updateMe,
  getAvatarUploadUrl,
  confirmAvatarUpload,
  updatePassword,
  requestEmailChange,
};
