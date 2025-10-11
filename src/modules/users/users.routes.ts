import express from 'express';
import authMiddleware from '@/shared/middleware/auth.middleware';
import * as usersController from '@/modules/users/users.controller';
import { updateUserSchema } from './users.dto';
import validate from '@/shared/middleware/validate.middleware';

const router = express.Router();

router.get('/me', authMiddleware, usersController.getMe);

router.patch(
  '/me',
  authMiddleware,
  validate(updateUserSchema),
  usersController.updateMe
);

export default router;
