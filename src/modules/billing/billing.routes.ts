import { Plan } from '@prisma/client';
import express from 'express';
import { container } from 'tsyringe';

import { BillingController } from '@/modules/billing/billing.controller';
import { createCheckoutSessionSchema } from '@/modules/billing/billing.dto';
import authMiddleware from '@/shared/middleware/auth.middleware';
import idempotencyMiddleware from '@/shared/middleware/idempotency.middleware';
import rateLimiterMiddleware from '@/shared/middleware/rate-limit.middleware';
import checkSubscription from '@/shared/middleware/subscription.middleware';
import validate from '@/shared/middleware/validate.middleware';

const router = express.Router();
const billingController = container.resolve(BillingController);

/**
 * @openapi
 * /billing/create-checkout-session:
 *   post:
 *     tags:
 *       - Billing
 *     summary: Create a Stripe checkout session for upgrading a subscription
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateCheckoutSessionInput'
 *     responses:
 *       '200':
 *         description: Checkout session created successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - url
 *               properties:
 *                 url:
 *                   type: string
 *                   format: uri
 *                   description: Stripe hosted checkout URL.
 *       '400':
 *         description: Request failed validation or attempted to checkout a free plan.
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
 *       '409':
 *         description: Subscription flow could not be completed (for example, session already active).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post(
  '/create-checkout-session',
  authMiddleware,
  rateLimiterMiddleware('identity'),
  validate(createCheckoutSessionSchema),
  billingController.createCheckoutSession.bind(billingController)
);

/**
 * @openapi
 * /billing/pro-feature:
 *   get:
 *     tags:
 *       - Billing
 *     summary: Example route gated behind a Pro subscription
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       '200':
 *         description: Feature content accessible to Pro or Enterprise members.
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
 *       '403':
 *         description: Active subscription does not include this feature.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get(
  '/pro-feature',
  authMiddleware,
  rateLimiterMiddleware('identity'),
  checkSubscription([Plan.PRO, Plan.ENTERPRISE]),
  billingController.getProFeature.bind(billingController)
);

/**
 * @openapi
 * /billing/create-checkout-session:
 *   post:
 *     tags:
 *       - Billing
 *     summary: Create a Stripe checkout session for upgrading a subscription
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: header
 *         name: Idempotency-Key
 *         schema:
 *           type: string
 *         description: Unique key to prevent duplicate checkout sessions.
 *     requestBody:
 */
router.post(
  '/create-checkout-session',
  authMiddleware,
  rateLimiterMiddleware('identity'),
  idempotencyMiddleware,
  validate(createCheckoutSessionSchema),
  billingController.createCheckoutSession.bind(billingController)
);

export default router;
