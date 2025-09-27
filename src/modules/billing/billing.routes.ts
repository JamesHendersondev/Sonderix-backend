import express from 'express';
import { Plan } from '@prisma/client';
import * as billingController from '@/modules/billing/billing.controller';
import authMiddleware from '@/shared/middleware/auth.middleware';
import checkSubscription from '@/shared/middleware/subscription.middleware';
import validate from '@/shared/middleware/validate.middleware';
import { createCheckoutSessionSchema } from './billing.dto';

const router = express.Router();

router.post(
  '/stripe',
  express.raw({ type: 'application/json' }),
  billingController.handleStripeWebhook
);

router.post(
  '/create-checkout-session',
  express.json(),
  authMiddleware,
  validate(createCheckoutSessionSchema),
  billingController.createCheckoutSession
);

router.get(
  '/pro-feature',
  authMiddleware,
  checkSubscription([Plan.PRO, Plan.ENTERPRISE]),
  billingController.getProFeature
);

export default router;
