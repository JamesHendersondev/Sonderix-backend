import express from 'express';
import { container } from 'tsyringe';

import { AccountController } from '@/modules/account/account.controller';
import * as validateSchema from '@/modules/account/account.dto';
import idempotencyMiddleware from '@/shared/middleware/idempotency.middleware';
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
 *     parameters:
 *       - in: header
 *         name: Idempotency-Key
 *         schema:
 *           type: string
 *         description: Unique key to prevent duplicate password reset emails.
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
  idempotencyMiddleware,
  validate(validateSchema.forgotPasswordSchema),
  accountController.requestPasswordReset.bind(accountController)
);

/**
 * @openapi
 * /account/reset-password:
 *   post:
 *     tags:
 *       - Account
 *     summary: Reset password using either a verification token or passwordReset JWT token
 *     description: |
 *       This endpoint supports two password reset flows:
 *
 *       **Flow 1: Email Verification Token (Forgot Password)**
 *       - User receives verification token via email
 *       - Submit token and new password in request body
 *       - Used for standard "forgot password" flow
 *
 *       **Flow 2: JWT passwordReset Token (After Account Unlock)**
 *       - User account was locked due to failed login attempts
 *       - After successful OTP/TOTP validation, user receives passwordReset JWT token
 *       - Submit passwordReset token in Authorization header and new password in body
 *       - Token field in body should be omitted or null
 *       - Used for mandatory password reset after account unlock
 *
 *       Both flows clear the refresh token cookie upon successful password reset.
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ResetPasswordInput'
 *           examples:
 *             emailTokenReset:
 *               summary: Reset with email verification token
 *               description: Standard forgot password flow using email verification token
 *               value:
 *                 token: "abc123def456ghi789"
 *                 password: "NewSecureP@ssw0rd123"
 *             jwtTokenReset:
 *               summary: Reset with passwordReset JWT token
 *               description: Mandatory reset after account unlock (token sent in Authorization header)
 *               value:
 *                 token: null
 *                 password: "NewSecureP@ssw0rd123"
 *     responses:
 *       '200':
 *         description: Password reset successfully. Refresh token cookie cleared.
 *         headers:
 *           Set-Cookie:
 *             description: Clears refresh token cookie.
 *             schema:
 *               type: string
 *               example: refreshToken=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; Secure; SameSite=Strict
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - message
 *               properties:
 *                 message:
 *                   type: string
 *                   example: Password reset completed successfully
 *       '400':
 *         description: Request failed validation or password policy requirements not met.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *             examples:
 *               invalidPassword:
 *                 summary: Password doesn't meet requirements
 *                 value:
 *                   message: Password must be at least 8 characters long and contain uppercase, lowercase, number, and special character
 *                   code: VALIDATION_ERROR
 *               missingFields:
 *                 summary: Missing required fields
 *                 value:
 *                   message: Password is required
 *                   code: VALIDATION_ERROR
 *       '401':
 *         description: Token is invalid, expired, or has incorrect token_type.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *             examples:
 *               invalidToken:
 *                 summary: Invalid or expired verification token
 *                 value:
 *                   message: Password reset token is invalid or expired
 *                   code: INVALID_TOKEN
 *               wrongTokenType:
 *                 summary: JWT token is not passwordReset type
 *                 value:
 *                   message: Invalid token type. Expected passwordReset token
 *                   code: INVALID_TOKEN
 *               expiredJWT:
 *                 summary: passwordReset JWT token expired
 *                 value:
 *                   message: Token has expired
 *                   code: TOKEN_EXPIRED
 *       '500':
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *
 * components:
 *   schemas:
 *     ResetPasswordInput:
 *       type: object
 *       required:
 *         - password
 *       properties:
 *         token:
 *           type: string
 *           nullable: true
 *           description: |
 *             Email verification token (for forgot password flow).
 *             Set to null or omit when using passwordReset JWT token in Authorization header.
 *           example: "abc123def456ghi789"
 *         password:
 *           type: string
 *           format: password
 *           minLength: 8
 *           description: New password that meets security requirements
 *           example: "NewSecureP@ssw0rd123"
 *
 *   securitySchemes:
 *     BearerAuth:
 *       type: http
 *       scheme: bearer
 *       bearerFormat: JWT
 *       description: |
 *         JWT token with token_type 'passwordReset' (used after account unlock).
 *         Format: Authorization: Bearer <passwordResetToken>
 */
router.post(
  '/reset-password',
  rateLimiterMiddleware('auth'),
  validate(validateSchema.PasswordResetSchema),
  accountController.resetPassword.bind(accountController)
);

export default router;
