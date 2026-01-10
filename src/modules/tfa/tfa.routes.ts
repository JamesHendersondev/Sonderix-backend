import express from 'express';
import { container } from 'tsyringe';

import { TfaController } from '@/modules/tfa/tfa.controller';
import { disableTfaSchema, enableTfaSchema } from '@/modules/tfa/tfa.dto';
import authMiddleware from '@/shared/middleware/auth.middleware';
import idempotencyMiddleware from '@/shared/middleware/idempotency.middleware';
import rateLimiterMiddleware from '@/shared/middleware/rate-limit.middleware';
import validate from '@/shared/middleware/validate.middleware';

const router = express.Router();
const tfaController = container.resolve(TfaController);

/**
 * @openapi
 * /tfa/setup:
 *   post:
 *     tags:
 *       - Two Factor Authentication
 *     summary: Begin two-factor authentication enrollment
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       '200':
 *         description: Two-factor setup initiated successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - message
 *                 - qrCodeURL
 *                 - manualEntryCode
 *               properties:
 *                 message:
 *                   type: string
 *                 qrCodeURL:
 *                   type: string
 *                   format: uri
 *                   description: Data URL containing a QR code for authenticator apps.
 *                 manualEntryCode:
 *                   type: string
 *                   description: Shared secret to enter manually in the authenticator app.
 *       '401':
 *         description: Access token missing or invalid.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '404':
 *         description: User account could not be located.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '409':
 *         description: Two-factor authentication is already configured for this account.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */

router.post(
  '/setup',
  authMiddleware,
  rateLimiterMiddleware('sensitive'),
  tfaController.initiateTfaSetup.bind(tfaController)
);

/**
 * @openapi
 * /tfa/enable:
 *   post:
 *     tags:
 *       - Two Factor Authentication
 *     summary: Verify the TOTP code and enable two-factor authentication
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/EnableTfaInput'
 *     responses:
 *       '200':
 *         description: Two-factor authentication enabled successfully and recovery codes generated.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - message
 *                 - recoveryCodes
 *               properties:
 *                 message:
 *                   type: string
 *                 recoveryCodes:
 *                   type: array
 *                   items:
 *                     type: string
 *                   description: List of backup codes presented only once. Store them securely.
 *       '400':
 *         description: Request failed validation.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '401':
 *         description: Provided TOTP token is invalid.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '404':
 *         description: A pending authenticator setup was not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '409':
 *         description: Two-factor authentication is already enabled.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post(
  '/enable',
  authMiddleware,
  rateLimiterMiddleware('sensitive'),
  validate(enableTfaSchema),
  tfaController.enableTfa.bind(tfaController)
);

/**
 * @openapi
 * /tfa/disable:
 *   post:
 *     tags:
 *       - Two Factor Authentication
 *     summary: Disable two-factor authentication
 *     description: Requires current password to confirm the destructive action.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/DisableTfaInput'
 *     responses:
 *       '200':
 *         description: Two-factor authentication has been disabled.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *       '401':
 *         description: Invalid password provided.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '404':
 *         description: Authenticator not found or not active.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post(
  '/disable',
  authMiddleware,
  rateLimiterMiddleware('sensitive'),
  validate(disableTfaSchema),
  tfaController.disableTfa.bind(tfaController)
);

/**
 * @openapi
 * /tfa/enable:
 *   post:
 *     tags:
 *       - Two Factor Authentication
 *     summary: Verify the TOTP code and enable two-factor authentication
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: header
 *         name: Idempotency-Key
 *         schema:
 *           type: string
 *         description: Unique key to prevent re-processing.
 *     requestBody:
 */
router.post(
  '/enable',
  authMiddleware,
  rateLimiterMiddleware('sensitive'),
  idempotencyMiddleware,
  validate(enableTfaSchema),
  tfaController.enableTfa.bind(tfaController)
);

export default router;
