import express from 'express';
import authMiddleware from '@/shared/middleware/auth.middleware';
import * as usersController from '@/modules/users/users.controller';
import {
  confirmAvatarUploadSchema,
  generateAvatarUploadUrlSchema,
  updateUserSchema,
} from './users.dto';
import validate from '@/shared/middleware/validate.middleware';

const router = express.Router();

router.get('/me', authMiddleware, usersController.getMe);

router.patch(
  '/me',
  authMiddleware,
  validate(updateUserSchema),
  usersController.updateMe
);

router.post(
  '/me/avatar-upload-url',
  authMiddleware,
  validate(generateAvatarUploadUrlSchema),
  usersController.getAvatarUploadUrl
);

router.post(
  '/me/avatar',
  authMiddleware,
  validate(confirmAvatarUploadSchema),
  usersController.confirmAvatarUpload
);

export default router;
