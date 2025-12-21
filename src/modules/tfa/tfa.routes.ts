import express from 'express';
import { container } from 'tsyringe';

import { TfaController } from '@/modules/tfa/tfa.controller';
import { enableTfaSchema } from '@/modules/tfa/tfa.dto';
import authMiddleware from '@/shared/middleware/auth.middleware';
import validate from '@/shared/middleware/validate.middleware';

const router = express.Router();
const getTfaController = () => container.resolve(TfaController);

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

router.post('/setup', authMiddleware, (req, res, next) =>
  getTfaController().initiateTfaSetup(req, res, next)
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
  validate(enableTfaSchema),
  (req, res, next) => getTfaController().enableTfa(req, res, next)
);
export default router;
