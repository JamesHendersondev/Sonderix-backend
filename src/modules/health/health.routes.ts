import express from 'express';
import { container } from 'tsyringe';

import { HealthController } from '@/modules/health/health.controller';
import rateLimiterMiddleware from '@/shared/middleware/rate-limit.middleware';

const router = express.Router();
const healthController = container.resolve(HealthController);

/**
 * @openapi
 * /health:
 *   get:
 *     tags:
 *       - Health
 *     summary: Check application health and dependencies status
 *     description: Returns the status of the application and its dependencies (Database, Redis).
 *     responses:
 *       '200':
 *         description: Health check performed successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   enum: ['ok', 'error']
 *                   description: Overall health status.
 *                   example: 'ok'
 *                 timestamp:
 *                   type: string
 *                   format: date-time
 *                   description: ISO timestamp of when the check was performed.
 *                 checks:
 *                   type: array
 *                   description: List of specific dependency checks.
 *                   items:
 *                     type: object
 *                     properties:
 *                       name:
 *                         type: string
 *                         enum: ['database', 'redis']
 *                       status:
 *                         type: string
 *                       message:
 *                         type: string
 *                         nullable: true
 */
router.get(
  '/health',
  rateLimiterMiddleware('global'),
  healthController.checkHealth.bind(healthController)
);

export default router;
