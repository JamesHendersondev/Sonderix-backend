import express from 'express';
import { container } from 'tsyringe';

import { AccountController } from '@/modules/account/account.controller';
import * as validateSchema from '@/modules/account/account.dto';
import rateLimiterMiddleware from '@/shared/middleware/rate-limit.middleware';
import validate from '@/shared/middleware/validate.middleware';

const router = express.Router();
const accountController = container.resolve(AccountController);

/**
 * @openapi
 * /account/forgot-password:
 *   post:
 *     tags:
 *       - Account
 *     summary: Initiate the password reset flow
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ForgotPasswordInput'
 *     responses:
 *       '200':
 *         description: Password reset email has been queued if the account exists.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - code
 *                 - message
 *               properties:
 *                 code:
 *                   type: string
 *                   example: PASSWORD_RESET_SENT
 *                 message:
 *                   type: string
 *       '400':
 *         description: Request failed validation.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post(
  '/forgot-password',
  rateLimiterMiddleware('auth'),
  validate(validateSchema.forgotPasswordSchema),
  accountController.requestPasswordReset.bind(accountController)
);

/**
 * @openapi
 * /account/reset-password:
 *   post:
 *     tags:
 *       - Account
 *     summary: Complete the password reset using a verification token
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ResetPasswordInput'
 *     responses:
 *       '200':
 *         description: Password reset successfully. Refresh token cookie cleared.
 *         headers:
 *           Set-Cookie:
 *             description: Clears refresh token cookie.
 *             schema:
 *               type: string
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - message
 *               properties:
 *                 message:
 *                   type: string
 *       '400':
 *         description: Request failed validation or password policy requirements not met.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '401':
 *         description: Password reset token is invalid or expired.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post(
  '/reset-password',
  rateLimiterMiddleware('auth'),
  validate(validateSchema.PasswordResetSchema),
  accountController.resetPassword.bind(accountController)
);

export default router;
