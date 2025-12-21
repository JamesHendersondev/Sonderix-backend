import express from 'express';
import { container } from 'tsyringe';

import { AuthController } from '@/modules/auth/auth.controller';
import * as validateSchema from '@/modules/auth/auth.dto';
import authMiddleware from '@/shared/middleware/auth.middleware';
import validate from '@/shared/middleware/validate.middleware';

const router = express.Router();
const getAuthController = () => container.resolve(AuthController);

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
  validate(validateSchema.registerUserSchema),
  (req, res, next) => getAuthController().register(req, res, next)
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
  validate(validateSchema.verifyEmailSchema),
  (req, res, next) => getAuthController().verifyEmail(req as never, res, next)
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
router.post('/login', validate(validateSchema.loginSchema), (req, res, next) =>
  getAuthController().login(req, res, next)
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
  validate(validateSchema.verify2fa),
  (req, res, next) => getAuthController().verify2fa(req, res, next)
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
  validate(validateSchema.resendEmailSchema),
  (req, res, next) => getAuthController().reSendEmailVerify(req, res, next)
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
router.post('/refresh', async (req, res, next) =>
  getAuthController().refreshSession(req, res, next)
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
router.get('/csrf-token', authMiddleware, (req, res, next) =>
  getAuthController().getCsrfToken(req, res, next)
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
router.post('/logout', authMiddleware, async (req, res, next) =>
  getAuthController().logout(req, res, next)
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
router.get('/sessions', authMiddleware, async (req, res, next) =>
  getAuthController().listSessions(req, res, next)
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
router.delete('/sessions/:sessionId', authMiddleware, async (req, res, next) =>
  getAuthController().revokeSession(req, res, next)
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
router.post('/sessions/others', authMiddleware, async (req, res, next) =>
  getAuthController().revokeAllOtherSessions(req, res, next)
);

export default router;
