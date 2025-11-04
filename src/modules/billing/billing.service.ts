import Stripe from 'stripe';
import { Plan, SubscriptionStatus } from '@prisma/client';
import { logger } from '@/lib/logger';
import * as usersRepository from '@/modules/users/users.repository';
import * as billingRepository from '@/modules/billing/billing.repository';
import ErrorCodes from '@/shared/constants/error-codes';
import AppError from '@/shared/utils/api-error';
import { stripe } from '@/config/stripe';
import { env } from '@/config/env';
import { FRONTEND_ROUTES } from '@/config/frontend-urls';

const PLAN_PRICE_IDS: Partial<Record<Plan, string>> = {
  [Plan.PRO]: env.STRIPE_PRO_PLAN_PRICE_ID,
  [Plan.ENTERPRISE]: env.STRIPE_ENTERPRISE_PLAN_PRICE_ID,
};

type StripeSubscriptionStatus = Stripe.Subscription.Status;

type SubscriptionItem = Stripe.SubscriptionItem;

type SubscriptionEventPayload = Stripe.Subscription | undefined;

const mapStripeStatusToSubscriptionStatus = (
  status: StripeSubscriptionStatus
): SubscriptionStatus => {
  switch (status) {
    case 'canceled':
      return SubscriptionStatus.CANCELED;
    case 'past_due':
    case 'unpaid':
    case 'incomplete':
    case 'incomplete_expired':
      return SubscriptionStatus.PAST_DUE;
    default:
      return SubscriptionStatus.ACTIVE;
  }
};

const mapLookupKeyToPlan = (lookupKey?: string | null): Plan => {
  switch (lookupKey) {
    case 'starter_plan':
      return Plan.STARTER;
    case 'pro_plan':
      return Plan.PRO;
    case 'enterprise_plan':
      return Plan.ENTERPRISE;
    default:
      return Plan.STARTER;
  }
};

const getPrimarySubscriptionItem = (
  items: Stripe.ApiList<SubscriptionItem>
): SubscriptionItem | undefined => {
  return items.data.find((item) => item.price?.lookup_key) ?? items.data[0];
};

const getStripeCustomerId = (
  customer: Stripe.Subscription['customer']
): string | null => {
  if (typeof customer === 'string') {
    return customer;
  }

  if (!customer) {
    return null;
  }

  return customer.id;
};

const getCurrentPeriodEnd = (item?: SubscriptionItem): Date => {
  const periodEndTimestamp = item?.current_period_end ?? 0;
  return new Date(periodEndTimestamp * 1000);
};

const handleInvoicePaid = async (event: Stripe.Event): Promise<void> => {
  const invoice = event.data.object as Stripe.Invoice | undefined;

  logger.info(
    {
      eventId: event.id,
      invoiceId: invoice?.id,
      customerId:
        typeof invoice?.customer === 'string'
          ? invoice?.customer
          : (invoice?.customer?.id ?? null),
    },
    'Processing invoice.paid event.'
  );
};

const handleSubscriptionCreatedOrUpdated = async (
  event: Stripe.Event
): Promise<void> => {
  const subscription = event.data.object as SubscriptionEventPayload;

  if (!subscription) {
    logger.warn(
      { eventId: event.id },
      'Received subscription event without subscription payload.'
    );
    return;
  }

  const stripeCustomerId = getStripeCustomerId(subscription.customer);

  if (!stripeCustomerId) {
    logger.error(
      { eventId: event.id, subscriptionId: subscription.id },
      'Unable to determine Stripe customer ID for subscription event.'
    );
    return;
  }

  const primaryItem = getPrimarySubscriptionItem(subscription.items);
  const lookupKey = primaryItem?.price?.lookup_key ?? null;
  const plan = mapLookupKeyToPlan(lookupKey);
  const status = mapStripeStatusToSubscriptionStatus(subscription.status);
  const currentPeriodEnd = getCurrentPeriodEnd(primaryItem);

  const user = await usersRepository.findByStripeCustomerId(stripeCustomerId);

  if (!user) {
    logger.error(
      {
        eventId: event.id,
        subscriptionId: subscription.id,
        customerId: stripeCustomerId,
      },
      'No user found for Stripe customer ID; skipping subscription upsert.'
    );
    return;
  }

  await billingRepository.upsertSubscription({
    stripeSubscriptionId: subscription.id,
    userId: user.id,
    plan,
    status,
    currentPeriodEnd,
  });

  logger.info(
    {
      eventId: event.id,
      subscriptionId: subscription.id,
      customerId: stripeCustomerId,
      userId: user.id,
      plan,
      status,
    },
    'Processed subscription creation/update event.'
  );
};

const handleSubscriptionDeleted = async (
  event: Stripe.Event
): Promise<void> => {
  const subscription = event.data.object as SubscriptionEventPayload;

  if (!subscription) {
    logger.warn(
      { eventId: event.id },
      'Received subscription.deleted event without subscription payload.'
    );
    return;
  }

  const primaryItem = getPrimarySubscriptionItem(subscription.items);
  const currentPeriodEnd = getCurrentPeriodEnd(primaryItem);

  await billingRepository.updateSubscriptionByStripeId(subscription.id, {
    status: SubscriptionStatus.CANCELED,
    plan: Plan.STARTER,
    currentPeriodEnd,
  });

  logger.info(
    {
      eventId: event.id,
      subscriptionId: subscription.id,
      customerId: getStripeCustomerId(subscription.customer),
    },
    'Processed subscription.deleted event.'
  );
};

const processWebhookEvent = async (event: Stripe.Event): Promise<void> => {
  switch (event.type) {
    case 'invoice.paid':
      await handleInvoicePaid(event);
      break;
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
      await handleSubscriptionCreatedOrUpdated(event);
      break;
    case 'customer.subscription.deleted':
      await handleSubscriptionDeleted(event);
      break;
    default:
      logger.warn(
        {
          eventId: event.id,
          type: event.type,
        },
        'Unhandled Stripe webhook event type received.'
      );
      break;
  }
};

const createCheckoutSession = async (userId: string, plan: Plan) => {
  const user = await usersRepository.findById(userId);

  let customerId: string;

  if (!user) {
    throw new AppError({
      message: ErrorCodes.USER.USER_NOT_FOUND.message,
      statusCode: ErrorCodes.USER.USER_NOT_FOUND.statusCode,
      isOperational: true,
      code: ErrorCodes.USER.USER_NOT_FOUND.code,
    });
  }

  if (
    user.subscription &&
    user.subscription.status === SubscriptionStatus.ACTIVE &&
    user.subscription.plan === plan
  ) {
    throw new AppError({
      message: 'You already have an active subscription.',
      statusCode: ErrorCodes.GENERAL.CONFLICT.statusCode,
      isOperational: true,
      code: ErrorCodes.GENERAL.CONFLICT.code,
    });
  }

  if (!user.stripeCustomerId) {
    const { id } = await stripe.customers.create({
      name: user.name ? user.name : 'None',
      email: user.email,
    });

    customerId = id;

    await usersRepository.updateStripeCustomerId(user.id, id);
  } else {
    customerId = user.stripeCustomerId;
  }

  const planId = PLAN_PRICE_IDS[plan];

  if (!planId) {
    throw new AppError({
      message: ErrorCodes.GENERAL.BAD_REQUEST.message,
      statusCode: ErrorCodes.GENERAL.BAD_REQUEST.statusCode,
      isOperational: true,
      code: ErrorCodes.GENERAL.BAD_REQUEST.code,
    });
  }

  return await stripe.checkout.sessions.create({
    customer: customerId,
    mode: 'subscription',
    line_items: [{ price: planId, quantity: 1 }],
    success_url: FRONTEND_ROUTES.billingSuccess,
    cancel_url: FRONTEND_ROUTES.billingCancel,
  });
};

export { processWebhookEvent, createCheckoutSession };
