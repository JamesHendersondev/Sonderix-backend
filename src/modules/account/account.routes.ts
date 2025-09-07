import validate from '@/shared/middleware/validate.middleware';
import * as validateSchema from '@/modules/account/account.dto';
import {
  requestPasswordReset,
  resetPassword,
} from '@/modules/account/account.controller';
import express from 'express';

const router = express.Router();

router.post(
  '/forgot-password',
  validate(validateSchema.forgotPasswordSchema),
  requestPasswordReset
);

router.post(
  '/reset-password',
  validate(validateSchema.PasswordResetSchema),
  resetPassword
);

export default router;
