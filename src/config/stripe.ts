import Stripe from 'stripe';

import { env } from '@/config/env';

const stripe = new Stripe(env.STRIPE_SECRET_KEY, {
  typescript: true,
  apiVersion: '2025-12-15.clover',
});

export { stripe };
