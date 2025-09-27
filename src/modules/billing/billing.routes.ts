import express from 'express';
import * as billingController from '@/modules/billing/billing.controller';
import authMiddleware from '@/shared/middleware/auth.middleware';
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
  express.raw({ type: 'application/json' }),
  authMiddleware,
  validate(createCheckoutSessionSchema),
  billingController.createCheckoutSession
);

export default router;
