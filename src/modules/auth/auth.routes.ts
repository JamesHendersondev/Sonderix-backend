import validate from '@/shared/middleware/validate.middleware';
import * as validateSchema from '@/modules/auth/auth.dto';
import * as controller from '@/modules/auth/auth.controller';
import express from 'express';
import authMiddleware from '@/shared/middleware/auth.middleware';

const router = express.Router();

router.post(
  '/register',
  validate(validateSchema.registerUserSchema),
  controller.register
);

router.get(
  '/verify-email',
  validate(validateSchema.verifyEmailSchema),
  controller.verifyEmail
);

router.post('/login', validate(validateSchema.loginSchema), controller.login);

router.post(
  '/verify-2fa',
  validate(validateSchema.verify2fa),
  controller.verify2fa
);

router.post(
  '/resend-verification',
  validate(validateSchema.resendEmailSchema),
  controller.reSendEmailVerify
);

router.post('/refresh', controller.refreshSession);

router.get('/csrf-token', authMiddleware, controller.getCsrfToken);

router.post('/logout', authMiddleware, controller.logout);

export default router;
