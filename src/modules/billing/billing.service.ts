import { Plan, SubscriptionStatus } from '@prisma/client';
import type Stripe from 'stripe';
import { inject, injectable } from 'tsyringe';

import { env } from '@/config/env';
import { FRONTEND_ROUTES } from '@/config/frontend-urls';
import { stripe } from '@/config/stripe';
import { logger } from '@/lib/logger';
import { BillingRepository } from '@/modules/billing/billing.repository';
import { UserGuardService } from '@/modules/users/user-guard.service';
import { UserRepository } from '@/modules/users/users.repository';
import { BaseService } from '@/shared/utils/base-service';

type StripeSubscriptionStatus = Stripe.Subscription.Status;
type SubscriptionItem = Stripe.SubscriptionItem;
type SubscriptionEventPayload = Stripe.Subscription | undefined;

@injectable()
class BillingService extends BaseService {
  constructor(
    @inject(BillingRepository)
    private readonly billingRepository: BillingRepository,
    @inject(UserGuardService)
    private readonly userGuardService: UserGuardService,
    @inject(UserRepository) private readonly userRepository: UserRepository
  ) {
    super();
  }

  private getPlanPriceId(plan: Plan): string | undefined {
    switch (plan) {
      case Plan.PRO:
        return env.STRIPE_PRO_PLAN_PRICE_ID;
      case Plan.ENTERPRISE:
        return env.STRIPE_ENTERPRISE_PLAN_PRICE_ID;
      case Plan.STARTER:
        return undefined;
      default:
        return undefined;
    }
  }

  private mapStripeStatusToSubscriptionStatus(
    status: StripeSubscriptionStatus
  ): SubscriptionStatus {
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
  }

  private mapLookupKeyToPlan(lookupKey?: string | null): Plan {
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
  }

  private getPrimarySubscriptionItem(
    items: Stripe.ApiList<SubscriptionItem>
  ): SubscriptionItem | undefined {
    return items.data.find((item) => item.price?.lookup_key) ?? items.data[0];
  }

  private getStripeCustomerId(
    customer: Stripe.Subscription['customer']
  ): string | null {
    if (typeof customer === 'string') {
      return customer;
    }

    if (!customer) {
      return null;
    }

    return customer.id;
  }

  private getCurrentPeriodEnd(item?: SubscriptionItem): Date {
    const periodEndTimestamp = item?.current_period_end ?? 0;
    return new Date(periodEndTimestamp * 1000);
  }

  private handleInvoicePaid(event: Stripe.Event): void {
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
  }

  private async handleSubscriptionCreatedOrUpdated(
    event: Stripe.Event
  ): Promise<void> {
    const subscription = event.data.object as SubscriptionEventPayload;

    if (!subscription) {
      logger.warn(
        { eventId: event.id },
        'Received subscription event without subscription payload.'
      );
      return;
    }

    const stripeCustomerId = this.getStripeCustomerId(subscription.customer);

    if (!stripeCustomerId) {
      logger.error(
        { eventId: event.id, subscriptionId: subscription.id },
        'Unable to determine Stripe customer ID for subscription event.'
      );
      return;
    }

    const primaryItem = this.getPrimarySubscriptionItem(subscription.items);
    const lookupKey = primaryItem?.price?.lookup_key ?? null;
    const plan = this.mapLookupKeyToPlan(lookupKey);
    const status = this.mapStripeStatusToSubscriptionStatus(
      subscription.status
    );
    const currentPeriodEnd = this.getCurrentPeriodEnd(primaryItem);

    const user =
      await this.userRepository.findByStripeCustomerId(stripeCustomerId);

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

    await this.billingRepository.upsertSubscription({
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
  }

  private async handleSubscriptionDeleted(event: Stripe.Event): Promise<void> {
    const subscription = event.data.object as SubscriptionEventPayload;

    if (!subscription) {
      logger.warn(
        { eventId: event.id },
        'Received subscription.deleted event without subscription payload.'
      );
      return;
    }

    const primaryItem = this.getPrimarySubscriptionItem(subscription.items);
    const currentPeriodEnd = this.getCurrentPeriodEnd(primaryItem);

    await this.billingRepository.updateSubscriptionByStripeId(subscription.id, {
      status: SubscriptionStatus.CANCELED,
      plan: Plan.STARTER,
      currentPeriodEnd,
    });

    logger.info(
      {
        eventId: event.id,
        subscriptionId: subscription.id,
        customerId: this.getStripeCustomerId(subscription.customer),
      },
      'Processed subscription.deleted event.'
    );
  }

  async processWebhookEvent(event: Stripe.Event): Promise<void> {
    switch (event.type) {
      case 'invoice.paid':
        this.handleInvoicePaid(event);
        break;
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
        await this.handleSubscriptionCreatedOrUpdated(event);
        break;
      case 'customer.subscription.deleted':
        await this.handleSubscriptionDeleted(event);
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
  }

  async createCheckoutSession(userId: string, plan: Plan) {
    const user = await this.userGuardService.requireUser({ userId });

    let customerId: string;

    if (
      user.subscription &&
      user.subscription.status === SubscriptionStatus.ACTIVE &&
      user.subscription.plan === plan
    ) {
      this.error('E-BILLING.SUBSCRIPTION_ALREADY_ACTIVE');
    }

    if (!user.stripeCustomerId) {
      const { id } = await stripe.customers.create({
        name: user.name ? user.name : 'None',
        email: user.email,
      });

      customerId = id;

      await this.userRepository.updateStripeCustomerId(user.id, id);
    } else {
      customerId = user.stripeCustomerId;
    }

    const planId = this.getPlanPriceId(plan);

    if (!planId) {
      this.error('E-GENERAL.BAD_REQUEST');
    }

    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: 'subscription',
      line_items: [{ price: planId, quantity: 1 }],
      success_url: FRONTEND_ROUTES.billingSuccess,
      cancel_url: FRONTEND_ROUTES.billingCancel,
    });

    console.log(
      '\x1b[1;32m' + '='.repeat(process.stdout.columns || 80) + '\x1b[0m'
    );
    console.log(session);
    console.log(
      '\x1b[1;31m' + '-'.repeat(process.stdout.columns || 80) + '\x1b[0m'
    );

    if (!session.url) {
      this.error('E-BILLING.CHECKOUT_SESSION_FAILED');
    }

    return session.url;
  }
}

export { BillingService };
