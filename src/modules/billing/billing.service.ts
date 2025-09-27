import Stripe from 'stripe';
import { logger } from '@/lib/logger';

const handleInvoicePaid = async (event: Stripe.Event): Promise<void> => {
  const invoice = event.data.object as Stripe.Invoice | undefined;

  logger.info(
    {
      eventId: event.id,
      invoiceId: invoice?.id,
      customerId: invoice?.customer ?? null,
    },
    'Processing invoice.paid event.'
  );
};

const handleSubscriptionCreated = async (
  event: Stripe.Event
): Promise<void> => {
  const subscription = event.data.object as Stripe.Subscription | undefined;

  logger.info(
    {
      eventId: event.id,
      subscriptionId: subscription?.id,
      customerId: subscription?.customer ?? null,
    },
    'Processing customer.subscription.created event.'
  );
};

const handleSubscriptionUpdated = async (
  event: Stripe.Event
): Promise<void> => {
  const subscription = event.data.object as Stripe.Subscription | undefined;

  logger.info(
    {
      eventId: event.id,
      subscriptionId: subscription?.id,
      customerId: subscription?.customer ?? null,
    },
    'Processing customer.subscription.updated event.'
  );
};

const handleSubscriptionDeleted = async (
  event: Stripe.Event
): Promise<void> => {
  const subscription = event.data.object as Stripe.Subscription | undefined;

  logger.info(
    {
      eventId: event.id,
      subscriptionId: subscription?.id,
      customerId: subscription?.customer ?? null,
    },
    'Processing customer.subscription.deleted event.'
  );
};

const processWebhookEvent = async (event: Stripe.Event): Promise<void> => {
  switch (event.type) {
    case 'invoice.paid':
      await handleInvoicePaid(event);
      break;
    case 'customer.subscription.created':
      await handleSubscriptionCreated(event);
      break;
    case 'customer.subscription.updated':
      await handleSubscriptionUpdated(event);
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

export { processWebhookEvent };
