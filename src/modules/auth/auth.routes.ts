import express from 'express';
import { container } from 'tsyringe';

import { AuthController } from '@/modules/auth/auth.controller';
import * as validateSchema from '@/modules/auth/auth.dto';
import authMiddleware from '@/shared/middleware/auth.middleware';
import rateLimiterMiddleware from '@/shared/middleware/rate-limit.middleware';
import validate from '@/shared/middleware/validate.middleware';

const router = express.Router();
const authController = container.resolve(AuthController);

/**
 * @openapi
 * /auth/register:
 *   post:
 *     tags:
 *       - Auth
 *     summary: Register a new user account
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/RegisterUserInput'
 *     responses:
 *       '201':
 *         description: User registration succeeded.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - message
 *                 - data
 *               properties:
 *                 message:
 *                   type: string
 *                 data:
 *                   type: object
 *                   required:
 *                     - email
 *                     - role
 *                     - isemailVerified
 *                   properties:
 *                     email:
 *                       type: string
 *                       format: email
 *                     name:
 *                       type: string
 *                       nullable: true
 *                     role:
 *                       type: string
 *                     isemailVerified:
 *                       type: boolean
 *       '400':
 *         description: Request failed validation.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '409':
 *         description: A user with the provided email already exists.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post(
  '/register',
  rateLimiterMiddleware('auth'),
  validate(validateSchema.registerUserSchema),
  authController.register.bind(authController)
);

/**
 * @openapi
 * /auth/verify-email:
 *   get:
 *     tags:
 *       - Auth
 *     summary: Confirm a pending email verification token
 *     parameters:
 *       - in: query
 *         name: token
 *         required: true
 *         schema:
 *           type: string
 *         description: Verification token issued via email.
 *     responses:
 *       '200':
 *         description: Email verified successfully.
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
 *         description: Token was not provided or failed validation.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '401':
 *         description: Verification token is invalid or expired.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get(
  '/verify-email',
  rateLimiterMiddleware('global'),
  validate(validateSchema.verifyEmailSchema),
  authController.verifyEmail.bind(authController)
);

/**
 * @openapi
 * /auth/login:
 *   post:
 *     tags:
 *       - Auth
 *     summary: Authenticate user credentials
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/LoginInput'
 *     responses:
 *       '200':
 *         description: Password validated. A session or 2FA challenge token is returned.
 *         headers:
 *           Set-Cookie:
 *             description: Refresh token cookie is issued when two-factor authentication is not required.
 *             schema:
 *               type: string
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - message
 *                 - data
 *               properties:
 *                 message:
 *                   type: string
 *                 data:
 *                   type: object
 *                   required:
 *                     - tfaRequired
 *                     - accessToken
 *                   properties:
 *                     tfaRequired:
 *                       type: boolean
 *                       description: Indicates whether an additional factor is required.
 *                     accessToken:
 *                       type: string
 *                       description: JWT granting API access or temporary token for the 2FA challenge.
 *                     challengeToken:
 *                       type: string
 *                       description: Present when `tfaRequired` is true and must be exchanged via /verify-2fa.
 *       '400':
 *         description: Request failed validation.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '401':
 *         description: Password is incorrect.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '403':
 *         description: Email address has not been verified.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '404':
 *         description: User with the supplied email was not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post(
  '/login',
  rateLimiterMiddleware('auth'),
  validate(validateSchema.loginSchema),
  authController.login.bind(authController)
);

/**
 * @openapi
 * /auth/verify-2fa:
 *   post:
 *     tags:
 *       - Auth
 *     summary: Complete two-factor authentication after verifying credentials
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/VerifyTwoFactorInput'
 *     responses:
 *       '200':
 *         description: Two-factor challenge completed and a long-lived session established.
 *         headers:
 *           Set-Cookie:
 *             description: Refresh token cookie issued for the authenticated session.
 *             schema:
 *               type: string
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - message
 *                 - accessToken
 *               properties:
 *                 message:
 *                   type: string
 *                 accessToken:
 *                   type: string
 *                   description: JWT granting API access.
 *       '400':
 *         description: Request failed validation.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '401':
 *         description: Challenge token or two-factor code is invalid.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post(
  '/verify-2fa',
  rateLimiterMiddleware('auth'),
  validate(validateSchema.verify2fa),
  authController.verify2fa.bind(authController)
);

/**
 * @openapi
 * /auth/resend-verification:
 *   post:
 *     tags:
 *       - Auth
 *     summary: Resend the account verification email
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ResendVerificationInput'
 *     responses:
 *       '200':
 *         description: A new verification email has been queued.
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
 *         description: Request failed validation.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '404':
 *         description: No user exists with the supplied email.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '409':
 *         description: The associated account is already verified.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post(
  '/resend-verification',
  rateLimiterMiddleware('auth'),
  validate(validateSchema.resendEmailSchema),
  authController.reSendEmailVerify.bind(authController)
);

/**
 * @openapi
 * /auth/refresh:
 *   post:
 *     tags:
 *       - Auth
 *     summary: Rotate the refresh token and issue a new access token
 *     description: >
 *       Expects a valid refresh token cookie. Returns a short-lived access token
 *       and rotates the refresh token cookie.
 *     responses:
 *       '200':
 *         description: Session refreshed successfully.
 *         headers:
 *           Set-Cookie:
 *             description: Rotated refresh token cookie.
 *             schema:
 *               type: string
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - message
 *                 - accessToken
 *               properties:
 *                 message:
 *                   type: string
 *                 accessToken:
 *                   type: string
 *                   description: Newly issued access token.
 *       '401':
 *         description: Refresh token missing, invalid, or expired.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post(
  '/refresh',
  rateLimiterMiddleware('identity'),
  authController.refreshSession.bind(authController)
);

/**
 * @openapi
 * /auth/csrf-token:
 *   get:
 *     tags:
 *       - Auth
 *     summary: Retrieve a CSRF token for subsequent state-changing requests
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       '200':
 *         description: CSRF token generated successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - csrfToken
 *               properties:
 *                 csrfToken:
 *                   type: string
 *       '401':
 *         description: Access token missing or invalid.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '403':
 *         description: Unable to issue a CSRF token for the current session.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get(
  '/csrf-token',
  authMiddleware,
  rateLimiterMiddleware('identity'),
  authController.getCsrfToken.bind(authController)
);

/**
 * @openapi
 * /auth/logout:
 *   post:
 *     tags:
 *       - Auth
 *     summary: Invalidate the active session and revoke refresh token
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       '200':
 *         description: Session terminated and refresh token cookie cleared.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - message
 *               properties:
 *                 message:
 *                   type: string
 *       '401':
 *         description: Access token missing or invalid.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post(
  '/logout',
  authMiddleware,
  rateLimiterMiddleware('identity'),
  authController.logout.bind(authController)
);

/**
 * @openapi
 * /auth/sessions:
 *   get:
 *     tags:
 *       - Auth
 *     summary: get all sessions data related to user
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       '200':
 *         description: All sessions successfully retrieved
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - sessions
 *               properties:
 *                 sessions:
 *                   type: array
 *                   items:
 *                     type: object
 *                     required:
 *                       - id
 *                       - lastUsedAt
 *                       - isCurrent
 *                     properties:
 *                       id:
 *                         type: string
 *                       ipAddress:
 *                         type: string
 *                         nullable: true
 *                       device:
 *                         type: string
 *                         nullable: true
 *                       lastUsedAt:
 *                         type: string
 *                         format: date-time
 *                       isCurrent:
 *                         type: boolean
 */
router.get(
  '/sessions',
  authMiddleware,
  rateLimiterMiddleware('identity'),
  authController.listSessions.bind(authController)
);

/**
 * @openapi
 * /auth/sessions/:sessionId:
 *   delete:
 *     tags:
 *       - Auth
 *     summary: delete the Specific session that are related to user.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       '200':
 *         description: given specific session has been deleted.
 */
router.delete(
  '/sessions/:sessionId',
  authMiddleware,
  rateLimiterMiddleware('identity'),
  authController.revokeSession.bind(authController)
);

/**
 * @openapi
 * /auth/sessions/others:
 *   post:
 *     tags:
 *       - Auth
 *     summary: delete all session related to user without current user session
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       '204':
 *         description: all session without current session
 */
router.post(
  '/sessions/others',
  authMiddleware,
  rateLimiterMiddleware('identity'),
  authController.revokeAllOtherSessions.bind(authController)
);

export default router;
