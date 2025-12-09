import type { RequestHandler } from 'express';
import type Stripe from 'stripe';

import { env } from '@/config/env';
import { stripe } from '@/config/stripe';
import type { createCheckoutSessionSchemaType } from '@/modules/billing/billing.dto';
import * as billingService from '@/modules/billing/billing.service';
import ErrorCodes from '@/shared/constants/error-codes';
import type { TypedRequestHandler } from '@/shared/types/express.types';
import AppError from '@/shared/utils/api-error';
import sendResponse from '@/shared/utils/response.util';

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

    sendResponse(res, 'S-BILLING.WEBHOOK_RECEIVED');
  } catch (error) {
    next(error);
  }
};

const createCheckoutSession: TypedRequestHandler<
  createCheckoutSessionSchemaType
> = async (req, res, next) => {
  try {
    const url = await billingService.createCheckoutSession(
      req.user.userId,
      req.body.plan
    );

    sendResponse(res, 'S-BILLING.CHECKOUT_SESSION_CREATED', { url: url });
  } catch (error) {
    next(error);
  }
};

const getProFeature: RequestHandler = (req, res) => {
  sendResponse(res, 'S-BILLING.PRO_FEATURE_ACCESSED');
};

export { createCheckoutSession, getProFeature, handleStripeWebhook };
