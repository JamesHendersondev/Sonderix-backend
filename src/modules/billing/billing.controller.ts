import { RequestHandler } from 'express';
import { stripe } from '@/config/stripe';
import Stripe from 'stripe';
import { env } from '@/config/env';
import ErrorCodes from '@/shared/constants/error-codes';
import AppError from '@/shared/utils/api-error';
import * as billingService from './billing.service';
import { TypedRequestHandler } from '@/shared/types/express.types';
import { createCheckoutSessionSchemaType } from './billing.dto';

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

export { handleStripeWebhook, createCheckoutSession, getProFeature };
