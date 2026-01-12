import express from 'express';
import { container } from 'tsyringe';

import { HealthController } from '@/modules/health/health.controller';
import rateLimiterMiddleware from '@/shared/middleware/rate-limit.middleware';

const router = express.Router();
const healthController = container.resolve(HealthController);

/**
 * @openapi
 * /healthz:
 *   get:
 *     tags:
 *       - Health
 *     summary: Liveness probe
 *     description: Checks if the application process is running. Does not check dependencies.
 *     responses:
 *       '200':
 *         description: Application is alive.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 code:
 *                   type: string
 *                   example: HEALTH_CHECK_OK
 *                 message:
 *                   type: string
 *                   example: System health check successful.
 *                 data:
 *                   type: object
 *                   properties:
 *                     status:
 *                       type: string
 *                       example: ok
 *                     timestamp:
 *                       type: string
 *                       format: date-time
 */
router.get(
  '/healthz',
  rateLimiterMiddleware('global'),
  healthController.liveness.bind(healthController)
);

/**
 * @openapi
 * /readyz:
 *   get:
 *     tags:
 *       - Health
 *     summary: Readiness probe
 *     description: Checks if the application and all dependencies (DB, Redis) are ready to accept traffic.
 *     responses:
 *       '200':
 *         description: Application is ready.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/HealthCheckResponse'
 *       '503':
 *         description: One or more dependencies are unavailable.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/HealthCheckResponse'
 * components:
 *   schemas:
 *     HealthCheckResponse:
 *       type: object
 *       properties:
 *         code:
 *           type: string
 *         message:
 *           type: string
 *         data:
 *           type: object
 *           properties:
 *             status:
 *               type: string
 *               enum: [ok, error]
 *             timestamp:
 *               type: string
 *               format: date-time
 *             checks:
 *               type: array
 *               items:
 *                 type: object
 *                 properties:
 *                   name:
 *                     type: string
 *                     enum: [database, redis]
 *                   status:
 *                     type: string
 *                     enum: [ok, error]
 *                   error:
 *                     type: string
 */
router.get(
  '/readyz',
  rateLimiterMiddleware('global'),
  healthController.readiness.bind(healthController)
);

/**
 * @openapi
 * /health:
 *   get:
 *     tags:
 *       - Health
 *     summary: Legacy health check
 *     description: Alias for /readyz for backward compatibility.
 *     responses:
 *       '200':
 *         description: Application is ready.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/HealthCheckResponse'
 *       '503':
 *         description: One or more dependencies are unavailable.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/HealthCheckResponse'
 */
router.get(
  '/health',
  rateLimiterMiddleware('global'),
  healthController.readiness.bind(healthController)
);

export default router;
