import express from 'express';
import { handleStripeWebhook } from '@/modules/billing/billing.controller';

const router = express.Router();

router.post(
  '/stripe',
  express.raw({ type: 'application/json' }),
  handleStripeWebhook
);

export default router;
