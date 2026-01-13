import type { RequestHandler } from 'express';
import express from 'express';
import passport from 'passport';
import { container } from 'tsyringe';

import { env } from '@/config/env';
import { AuthController } from '@/modules/auth/auth.controller';
import * as validateSchema from '@/modules/auth/auth.dto';
import { JwksController } from '@/modules/auth/jwks.controller';
import authMiddleware from '@/shared/middleware/auth.middleware';
import idempotencyMiddleware from '@/shared/middleware/idempotency.middleware';
import rateLimiterMiddleware from '@/shared/middleware/rate-limit.middleware';
import validate from '@/shared/middleware/validate.middleware';

const router = express.Router();
const authController = container.resolve(AuthController);
const jwksController = container.resolve(JwksController);

/**
 * @openapi
 * /auth/register:
 *   post:
 *     tags:
 *       - Auth
 *     summary: Register a new user account
 *     parameters:
 *       - in: header
 *         name: Idempotency-Key
 *         schema:
 *           type: string
 *         description: Unique key to prevent duplicate registrations on retry.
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
 *                     - isEmailVerified
 *                   properties:
 *                     email:
 *                       type: string
 *                       format: email
 *                     name:
 *                       type: string
 *                       nullable: true
 *                     role:
 *                       type: string
 *                     isEmailVerified:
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
  idempotencyMiddleware,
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
  validate(validateSchema.verifyEmailGetSchema),
  authController.verifyEmailGet.bind(authController)
);

/**
 * @openapi
 * /auth/verify-email:
 *   post:
 *     tags:
 *       - Auth
 *     summary: Verify email with TOTP for locked accounts
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - totp
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *                 description: User's email address
 *               totp:
 *                 type: string
 *                 description: Time-based one-time password from authenticator
 *     responses:
 *       '200':
 *         description: Email verified successfully with password reset required.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 passwordResetRequired:
 *                   type: boolean
 *                 passwordResetAccessToken:
 *                   type: string
 *                 userIdentifier:
 *                   type: string
 *       '400':
 *         description: Invalid request body.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '401':
 *         description: Invalid TOTP or authenticator not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post(
  '/verify-email',
  rateLimiterMiddleware('global'),
  validate(validateSchema.verifyEmailPostSchema),
  authController.verifyEmailPost.bind(authController)
);

/**
 * @openapi
 * /auth/login:
 *   post:
 *     tags:
 *       - Auth
 *     summary: Authenticate user credentials
 *     description: |
 *       Authenticates a user with email and password. Depending on account security settings and login context,
 *       the response may require additional verification steps such as two-factor authentication (2FA),
 *       adaptive verification for new locations, or password reset.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/LoginInput'
 *     responses:
 *       '200':
 *         description: Authentication successful or additional verification required.
 *         headers:
 *           Set-Cookie:
 *             description: Refresh token cookie is issued only when login is fully successful without additional verification.
 *             schema:
 *               type: string
 *         content:
 *           application/json:
 *             schema:
 *               oneOf:
 *                 - type: object
 *                   description: Successful login without additional verification
 *                   required:
 *                     - message
 *                     - data
 *                   properties:
 *                     message:
 *                       type: string
 *                       example: Login successful
 *                     data:
 *                       type: object
 *                       required:
 *                         - tfaRequired
 *                         - accessToken
 *                       properties:
 *                         tfaRequired:
 *                           type: boolean
 *                           example: false
 *                           description: Indicates no additional verification is required.
 *                         accessToken:
 *                           type: string
 *                           description: JWT access token granting full API access.
 *                 - type: object
 *                   description: Two-factor authentication required
 *                   required:
 *                     - message
 *                     - data
 *                   properties:
 *                     message:
 *                       type: string
 *                       example: Two-factor authentication is required to complete login.
 *                     data:
 *                       type: object
 *                       required:
 *                         - tfaRequired
 *                         - challengeToken
 *                       properties:
 *                         tfaRequired:
 *                           type: boolean
 *                           example: true
 *                           description: Indicates 2FA verification is required.
 *                         challengeToken:
 *                           type: string
 *                           description: Temporary JWT token that must be exchanged via /verify-2fa endpoint.
 *                 - type: object
 *                   description: Adaptive verification required (new location detected)
 *                   required:
 *                     - message
 *                     - data
 *                   properties:
 *                     message:
 *                       type: string
 *                       example: Adaptive verification required. Please check your email for verification code.
 *                     data:
 *                       type: object
 *                       required:
 *                         - adaptiveOtpRequired
 *                         - userIdentifier
 *                         - adaptiveAccessToken
 *                       properties:
 *                         adaptiveOtpRequired:
 *                           type: boolean
 *                           example: true
 *                           description: Indicates adaptive OTP verification is required.
 *                         userIdentifier:
 *                           type: string
 *                           format: email
 *                           description: User's email address where the verification code was sent.
 *                         adaptiveAccessToken:
 *                           type: string
 *                           description: Temporary JWT token for adaptive verification that must be used to submit the OTP code.
 *                 - type: object
 *                   description: Password reset required
 *                   required:
 *                     - message
 *                     - data
 *                   properties:
 *                     message:
 *                       type: string
 *                       example: Password reset is required to continue.
 *                     data:
 *                       type: object
 *                       required:
 *                         - passwordResetRequired
 *                         - passwordResetAccessToken
 *                         - userIdentifier
 *                       properties:
 *                         passwordResetRequired:
 *                           type: boolean
 *                           example: true
 *                           description: Indicates password reset is required.
 *                         passwordResetAccessToken:
 *                           type: string
 *                           description: Temporary JWT token for password reset verification.
 *                         userIdentifier:
 *                           type: string
 *                           format: email
 *                           description: User's email address for password reset.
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
 *       '423':
 *         description: Account is temporarily or permanently locked due to failed attempts.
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
 *     parameters:
 *       - in: header
 *         name: Idempotency-Key
 *         schema:
 *           type: string
 *         description: Unique key to prevent duplicate emails on retry.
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
 *                   example: Verification email has been sent successfully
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
 *       '429':
 *         description: Too many requests. Rate limit exceeded.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */

router.post(
  '/resend-verification',
  rateLimiterMiddleware('auth'),
  idempotencyMiddleware,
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
  rateLimiterMiddleware('auth'),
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
 *                       - ipAddress
 *                     properties:
 *                       id:
 *                         type: string
 *                       ipAddress:
 *                         type: string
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

/**
 * @openapi
 * /auth/verify-recovery-code:
 *   post:
 *     tags:
 *       - Auth
 *     summary: Login using a backup recovery code
 *     description: Allows a user to log in when they have lost access to their 2FA device. The recovery code is single-use.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/VerifyRecoveryCodeInput'
 *     responses:
 *       '200':
 *         description: Login successful.
 *         headers:
 *           Set-Cookie:
 *             description: Refresh token cookie is issued.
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
 *       '400':
 *         description: Validation error.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '401':
 *         description: Invalid recovery code.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '404':
 *         description: User or authenticator not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post(
  '/verify-recovery-code',
  rateLimiterMiddleware('auth'),
  validate(validateSchema.verifyRecoveryCodeSchema),
  authController.verifyRecoveryCode.bind(authController)
);

/**
 * @openapi
 * /auth/google:
 *   get:
 *     tags:
 *       - Auth
 *     summary: Initiate Google OAuth login
 *     description: Redirects the user to Google's consent screen.
 *     responses:
 *       '302':
 *         description: Redirect to Google.
 */
router.get(
  '/google',
  rateLimiterMiddleware('auth'),
  passport.authenticate('google', {
    session: false,
    scope: ['profile', 'email'],
  }) as RequestHandler
);

/**
 * @openapi
 * /auth/google/callback:
 *   get:
 *     tags:
 *       - Auth
 *     summary: Handle Google OAuth callback
 *     description: Processes the redirect from Google, creates/links the user, and redirects to the frontend with tokens.
 *     responses:
 *       '302':
 *         description: Redirect to frontend with access token in URL and refresh token in cookie.
 */
router.get(
  '/google/callback',
  rateLimiterMiddleware('auth'),
  passport.authenticate('google', {
    session: false,
    failureRedirect: `${env.FRONTEND_URL}/login?error=oauth_failed`,
  }) as RequestHandler,
  authController.googleCallback.bind(authController)
);

/**
 * @openapi
 * /auth/magic-login:
 *   post:
 *     tags:
 *       - Auth
 *     summary: Request a magic login link
 *     parameters:
 *       - in: header
 *         name: Idempotency-Key
 *         schema:
 *           type: string
 *         description: Unique key to prevent duplicate magic links on retry.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/MagicLoginRequestInput'
 *     responses:
 *       '200':
 *         description: Magic link sent if account exists.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *       '400':
 *         description: Validation error.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post(
  '/magic-login',
  rateLimiterMiddleware('auth'),
  idempotencyMiddleware,
  validate(validateSchema.magicLoginRequestSchema),
  authController.requestMagicLink.bind(authController)
);

/**
 * @openapi
 * /auth/verify-magic-token:
 *   post:
 *     tags:
 *       - Auth
 *     summary: Verify magic link token and login
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/VerifyMagicLinkInput'
 *     responses:
 *       '200':
 *         description: Login successful.
 *         headers:
 *           Set-Cookie:
 *             description: Refresh token cookie is issued.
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
 *       '401':
 *         description: Invalid or expired token.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post(
  '/verify-magic-token',
  rateLimiterMiddleware('auth'),
  validate(validateSchema.verifyMagicLinkSchema),
  authController.verifyMagicLink.bind(authController)
);

/**
 * @openapi
 * /auth/.well-known/jwks.json:
 *   get:
 *     tags:
 *       - Auth
 *     summary: Retrieve JSON Web Key Set (JWKS)
 *     description: Public endpoint to retrieve the public keys used to verify JWT signatures.
 *     responses:
 *       '200':
 *         description: JWKS returned successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 keys:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       kty:
 *                         type: string
 *                         example: RSA
 *                       use:
 *                         type: string
 *                         example: sig
 *                       kid:
 *                         type: string
 *                       alg:
 *                         type: string
 *                         example: RS256
 *                       n:
 *                         type: string
 *                       e:
 *                         type: string
 */
router.get(
  '/.well-known/jwks.json',
  rateLimiterMiddleware('global'),
  jwksController.getJwks.bind(jwksController)
);

export default router;
