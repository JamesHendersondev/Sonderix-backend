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
 *     description: |
 *       Lightweight check that returns 200 if the Node.js process is running.
 *       Does NOT check database or dependencies.
 *       Used by container orchestrators (Kubernetes) to detect if the process has crashed or deadlocked.
 *       If this fails, the container should be restarted.
 *     responses:
 *       '200':
 *         description: Process is alive and running.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   enum: ['ok']
 *                   example: 'ok'
 *                 timestamp:
 *                   type: string
 *                   format: date-time
 *                   description: ISO timestamp of when the check was performed.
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
 *     description: |
 *       Deep health check that verifies all dependencies (Database, Redis) are accessible.
 *       Returns 200 if ready to accept traffic, 503 if any dependency is unavailable.
 *       Used by load balancers to determine if this instance should receive traffic.
 *       If this fails, traffic is routed elsewhere but the container is NOT restarted.
 *     responses:
 *       '200':
 *         description: Application is ready and all dependencies are healthy.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   enum: ['ok']
 *                   example: 'ok'
 *                 timestamp:
 *                   type: string
 *                   format: date-time
 *                 checks:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       name:
 *                         type: string
 *                         enum: ['database', 'redis']
 *                       status:
 *                         type: string
 *                         enum: ['ok', 'error']
 *                       message:
 *                         type: string
 *                         nullable: true
 *       '503':
 *         description: Application is not ready - one or more dependencies are unavailable.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   enum: ['error']
 *                   example: 'error'
 *                 timestamp:
 *                   type: string
 *                   format: date-time
 *                 checks:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       name:
 *                         type: string
 *                       status:
 *                         type: string
 *                       message:
 *                         type: string
 *                         nullable: true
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
 *     summary: Legacy health check endpoint
 *     description: |
 *       Legacy endpoint maintained for backward compatibility.
 *       Performs the same deep check as /readyz.
 *       New integrations should use /healthz (liveness) or /readyz (readiness) instead.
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
  healthController.readiness.bind(healthController)
);

export default router;
