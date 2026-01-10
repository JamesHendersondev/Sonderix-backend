import express from 'express';
import { container } from 'tsyringe';

import { UsersController } from '@/modules/users/users.controller';
import {
  confirmAvatarUploadSchema,
  generateAvatarUploadUrlSchema,
  updateEmailSchema,
  updatePasswordSchema,
  updateUserSchema,
} from '@/modules/users/users.dto';
import authMiddleware from '@/shared/middleware/auth.middleware';
import idempotencyMiddleware from '@/shared/middleware/idempotency.middleware';
import rateLimiterMiddleware from '@/shared/middleware/rate-limit.middleware';
import validate from '@/shared/middleware/validate.middleware';

const router = express.Router();
const usersController = container.resolve(UsersController);

/**
 * @openapi
 * /users/me:
 *   get:
 *     tags:
 *       - Users
 *     summary: Retrieve the authenticated user's profile
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       '200':
 *         description: Profile details returned successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - message
 *                 - user
 *               properties:
 *                 message:
 *                   type: string
 *                 user:
 *                   type: object
 *                   required:
 *                     - id
 *                     - email
 *                     - role
 *                     - emailVerified
 *                   properties:
 *                     id:
 *                       type: string
 *                     name:
 *                       type: string
 *                       nullable: true
 *                     email:
 *                       type: string
 *                       format: email
 *                     role:
 *                       type: string
 *                     emailVerified:
 *                       type: string
 *                       format: date-time
 *                       nullable: true
 *                     avatarUrl:
 *                       type: string
 *                       format: uri
 *                       nullable: true
 *       '401':
 *         description: Access token missing or invalid.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '404':
 *         description: User record could not be found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get(
  '/me',
  authMiddleware,
  rateLimiterMiddleware('identity'),
  usersController.getMe.bind(usersController)
);

/**
 * @openapi
 * /users/me:
 *   patch:
 *     tags:
 *       - Users
 *     summary: Update the authenticated user's profile details
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UpdateUserProfileInput'
 *     responses:
 *       '200':
 *         description: Profile updated successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - message
 *                 - user
 *               properties:
 *                 message:
 *                   type: string
 *                 user:
 *                   type: object
 *                   properties:
 *                     id:
 *                       type: string
 *                     name:
 *                       type: string
 *                       nullable: true
 *                     email:
 *                       type: string
 *                       format: email
 *                     role:
 *                       type: string
 *                     emailVerified:
 *                       type: string
 *                       format: date-time
 *                       nullable: true
 *                     avatarUrl:
 *                       type: string
 *                       format: uri
 *                       nullable: true
 *       '400':
 *         description: Request failed validation or provided values were not acceptable.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '401':
 *         description: Access token missing or invalid.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.patch(
  '/me',
  authMiddleware,
  rateLimiterMiddleware('identity'),
  validate(updateUserSchema),
  usersController.updateMe.bind(usersController)
);

/**
 * @openapi
 * /users/me/avatar-upload-url:
 *   post:
 *     tags:
 *       - Users
 *     summary: Generate a signed upload payload for user avatars
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/GenerateAvatarUploadUrlInput'
 *     responses:
 *       '200':
 *         description: Signed upload parameters returned successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - signature
 *                 - timestamp
 *                 - apiKey
 *                 - publicId
 *                 - folder
 *                 - allowedFormats
 *               properties:
 *                 signature:
 *                   type: string
 *                 timestamp:
 *                   type: integer
 *                 apiKey:
 *                   type: string
 *                 publicId:
 *                   type: string
 *                 folder:
 *                   type: string
 *                 allowedFormats:
 *                   type: array
 *                   items:
 *                     type: string
 *       '400':
 *         description: Request failed validation or an unsupported file type was requested.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '401':
 *         description: Access token missing or invalid.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '413':
 *         description: Requested upload exceeds the 5MB size limit.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post(
  '/me/avatar-upload-url',
  authMiddleware,
  rateLimiterMiddleware('identity'),
  validate(generateAvatarUploadUrlSchema),
  usersController.getAvatarUploadUrl.bind(usersController)
);

/**
 * @openapi
 * /users/me/avatar:
 *   post:
 *     tags:
 *       - Users
 *     summary: Confirm an uploaded avatar and persist it to the user profile
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ConfirmAvatarUploadInput'
 *     responses:
 *       '200':
 *         description: Avatar stored successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - id
 *                 - email
 *                 - role
 *               properties:
 *                 id:
 *                   type: string
 *                 name:
 *                   type: string
 *                   nullable: true
 *                 email:
 *                   type: string
 *                   format: email
 *                 role:
 *                   type: string
 *                 emailVerified:
 *                   type: string
 *                   format: date-time
 *                   nullable: true
 *                 avatarUrl:
 *                   type: string
 *                   format: uri
 *                   description: URL of the persisted avatar image.
 *       '400':
 *         description: Upload signature validation failed.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '401':
 *         description: Access token missing or invalid.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '413':
 *         description: Uploaded file exceeds the supported size limit.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post(
  '/me/avatar',
  authMiddleware,
  rateLimiterMiddleware('identity'),
  validate(confirmAvatarUploadSchema),
  usersController.confirmAvatarUpload.bind(usersController)
);

/**
 * @openapi
 * /users/me/password:
 *   patch:
 *     tags:
 *       - Users
 *     summary: Reset user Password if User logged in and Know he's Current Password
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UpdatePasswordInput'
 *     responses:
 *       '200':
 *         description: Password updated successfully.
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
 *         description: Request failed validation (e.g., new password does not meet complexity requirements).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '401':
 *         description: Access token is missing, invalid, or the provided `currentPassword` is incorrect.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '404':
 *         description: User associated with the access token could not be found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */

router.patch(
  '/me/password',
  authMiddleware,
  rateLimiterMiddleware('sensitive'),
  validate(updatePasswordSchema),
  usersController.updatePassword.bind(usersController)
);

/**
 * @openapi
 * /users/me/email:
 *   post:
 *     tags:
 *       - Users
 *     summary: Change User Email Address
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UpdateEmailSchema'
 *     responses:
 *       '200':
 *         description: A verification link has been sent to your new email address to confirm the change.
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
 *         description: Request failed validation
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '401':
 *         description: Access token is missing, invalid, or the provided `currentPassword` is incorrect.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '409':
 *         description: "User given New Email address already In use"
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */

router.post(
  '/me/email',
  authMiddleware,
  rateLimiterMiddleware('sensitive'),
  validate(updateEmailSchema),
  usersController.requestEmailChange.bind(usersController)
);

/**
 * @openapi
 * /users/me/email:
 *   post:
 *     tags:
 *       - Users
 *     summary: Change User Email Address
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: header
 *         name: Idempotency-Key
 *         schema:
 *           type: string
 *         description: Unique key to prevent duplicate email change requests.
 *     requestBody:
 */

router.post(
  '/me/email',
  authMiddleware,
  rateLimiterMiddleware('sensitive'),
  idempotencyMiddleware,
  validate(updateEmailSchema),
  usersController.requestEmailChange.bind(usersController)
);

export default router;
