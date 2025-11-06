import prisma from '@/lib/prisma';
import { BaseRepository } from '@/shared/utils/base-repository';
import { Plan, Subscription, SubscriptionStatus } from '@prisma/client';

type UpsertSubscriptionInput = {
  stripeSubscriptionId: string;
  userId: string;
  plan: Plan;
  status: SubscriptionStatus;
  currentPeriodEnd: Date;
};

type UpdateSubscriptionInput = {
  plan?: Plan;
  status?: SubscriptionStatus;
  currentPeriodEnd?: Date;
};

class BillingRepository extends BaseRepository {
  public constructor() {
    super(prisma);
  }

  async upsertSubscription(data: UpsertSubscriptionInput) {
    return this.execute(
      'Creating New Subscription for User using Stripe ID',
      async () => {
        return this.prisma.subscription.upsert({
          where: { stripeSubscriptionId: data.stripeSubscriptionId },
          update: {
            plan: data.plan,
            status: data.status,
            currentPeriodEnd: data.currentPeriodEnd,
          },
          create: {
            stripeSubscriptionId: data.stripeSubscriptionId,
            plan: data.plan,
            status: data.status,
            currentPeriodEnd: data.currentPeriodEnd,
            user: {
              connect: { id: data.userId },
            },
          },
        });
      }
    );
  }

  async updateSubscriptionByStripeId(
    stripeSubscriptionId: string,
    data: UpdateSubscriptionInput
  ) {
    return this.execute(
      'Updating Subscription by Using Stripe Id',
      async () => {
        return this.prisma.subscription.update({
          where: { stripeSubscriptionId },
          data,
        });
      }
    );
  }

  async findSubscriptionByUserId(userId: string): Promise<Subscription | null> {
    return this.execute('Finding Subscription by using User Id', async () => {
      return prisma.subscription.findUnique({
        where: { userId },
      });
    });
  }
}

export const billingRepository = new BillingRepository();
export type { UpsertSubscriptionInput, UpdateSubscriptionInput };
