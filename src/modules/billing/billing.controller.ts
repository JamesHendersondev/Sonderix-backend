import type { RequestHandler } from 'express';
import type Stripe from 'stripe';

import { env } from '@/config/env';
import { stripe } from '@/config/stripe';
import type { createCheckoutSessionSchemaType } from '@/modules/billing/billing.dto';
import * as billingService from '@/modules/billing/billing.service';
import ErrorCodes from '@/shared/constants/error-codes';
import type { TypedRequestHandler } from '@/shared/types/express.types';
import AppError from '@/shared/utils/api-error';
import { BaseController } from '@/shared/utils/base-controller';

class BillingController extends BaseController {
  // eslint-disable-next-line @typescript-eslint/no-useless-constructor
  constructor() {
    super();
  }

  public handleStripeWebhook: RequestHandler = async (req, res, next) => {
    try {
      const signature = req.headers['stripe-signature'];

      if (!signature) {
        throw new AppError({
          message: ErrorCodes.VALIDATION.INVALID_WEBHOOK_SIGNATURE.message,
          statusCode:
            ErrorCodes.VALIDATION.INVALID_WEBHOOK_SIGNATURE.statusCode,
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
          statusCode:
            ErrorCodes.VALIDATION.INVALID_WEBHOOK_SIGNATURE.statusCode,
          isOperational: true,
          code: ErrorCodes.VALIDATION.INVALID_WEBHOOK_SIGNATURE.code,
        });
      }

      await billingService.processWebhookEvent(event);

      this.response(res, 'S-BILLING.WEBHOOK_RECEIVED');
    } catch (error) {
      next(error);
    }
  };

  public createCheckoutSession: TypedRequestHandler<createCheckoutSessionSchemaType> =
    async (req, res, next) => {
      try {
        const url = await billingService.createCheckoutSession(
          req.user.userId,
          req.body.plan
        );

        this.response(res, 'S-BILLING.CHECKOUT_SESSION_CREATED', { url: url });
      } catch (error) {
        next(error);
      }
    };

  public getProFeature: RequestHandler = (req, res) => {
    this.response(res, 'S-BILLING.PRO_FEATURE_ACCESSED');
  };
}

const billingController = new BillingController();

export { billingController };
