import type { RequestHandler } from 'express';
import type Stripe from 'stripe';

import { env } from '@/config/env';
import { stripe } from '@/config/stripe';
import type { createCheckoutSessionSchemaType } from '@/modules/billing/billing.dto';
import * as billingService from '@/modules/billing/billing.service';
import ErrorCodes from '@/shared/constants/error-codes';
import type { TypedRequestHandler } from '@/shared/types/express.types';
import AppError from '@/shared/utils/api-error';

const handleStripeWebhook: RequestHandler = async (req, res, next) => {
  try {
    const signature = req.headers['stripe-signature'];

    if (!signature) {
      throw new AppError({
        message: ErrorCodes.VALIDATION.INVALID_WEBHOOK_SIGNATURE.message,
        statusCode: ErrorCodes.VALIDATION.INVALID_WEBHOOK_SIGNATURE.statusCode,
        isOperational: true,
        code: ErrorCodes.VALIDATION.INVALID_WEBHOOK_SIGNATURE.code,
      });
    }

    let event: Stripe.Event;

    try {
      event = stripe.webhooks.constructEvent(
        req.body as Buffer,
        signature,
        env.STRIPE_WEBHOOK_SECRET
      );
    } catch (err: unknown) {
      if (err instanceof AppError) {
        throw err;
      }
      throw new AppError({
        message: ErrorCodes.VALIDATION.INVALID_WEBHOOK_SIGNATURE.message,
        statusCode: ErrorCodes.VALIDATION.INVALID_WEBHOOK_SIGNATURE.statusCode,
        isOperational: true,
        code: ErrorCodes.VALIDATION.INVALID_WEBHOOK_SIGNATURE.code,
      });
    }

    await billingService.processWebhookEvent(event);
    res.status(200).json({ received: true });
  } catch (error) {
    next(error);
  }
};

const createCheckoutSession: TypedRequestHandler<
  createCheckoutSessionSchemaType
> = async (req, res, next) => {
  try {
    const response = await billingService.createCheckoutSession(
      req.user.userId,
      req.body.plan
    );

    res.status(200).json({ url: response.url });
  } catch (error) {
    next(error);
  }
};

const getProFeature: RequestHandler = (req, res) => {
  res.status(200).json({
    message: 'Welcome! You have access to this exclusive Pro feature.',
  });
};

export { createCheckoutSession, getProFeature, handleStripeWebhook };
