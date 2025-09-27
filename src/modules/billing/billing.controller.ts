import { RequestHandler } from 'express';
import { stripe } from '@/config/stripe';
import Stripe from 'stripe';
import { env } from '@/config/env';
import ErrorCodes from '@/shared/constants/error-codes';
import AppError from '@/shared/utils/api-error';
import * as billingService from './billing.service';

export const handleStripeWebhook: RequestHandler = async (req, res, next) => {
  try {
    const signature = req.headers['stripe-signature'];
    const wenHookSecret = env.STRIPE_WEBHOOK_SECRET;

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
        req.body,
        signature,
        env.STRIPE_SECRET_KEY
      );
      await billingService.processWebhookEvent(event);
      res.status(200).json({ received: true });
    } catch (error) {
      throw new AppError({
        message: ErrorCodes.VALIDATION.INVALID_WEBHOOK_SIGNATURE.message,
        statusCode: ErrorCodes.VALIDATION.INVALID_WEBHOOK_SIGNATURE.statusCode,
        isOperational: true,
        code: ErrorCodes.VALIDATION.INVALID_WEBHOOK_SIGNATURE.code,
      });
    }

    res.status(200).json({ received: true });
  } catch (error) {
    next(error);
  }
};
