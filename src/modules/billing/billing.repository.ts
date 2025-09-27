import prisma from '@/lib/prisma';
import { Plan, SubscriptionStatus } from '@prisma/client';
import type { Prisma } from '@prisma/client';

type UpsertSubscriptionInput = {
  stripeSubscriptionId: string;
  stripeCustomerId: string;
  plan: Plan;
  status: SubscriptionStatus;
  currentPeriodEnd: Date;
};

type UpdateSubscriptionInput = {
  plan?: Plan;
  status?: SubscriptionStatus;
  currentPeriodEnd?: Date;
};

const upsertSubscription = async (data: UpsertSubscriptionInput) => {
  const connectUserByStripeCustomerId = {
    stripeCustomerId: data.stripeCustomerId,
  } as unknown as Prisma.UserWhereUniqueInput;

  return prisma.subscription.upsert({
    where: { stripeSubscriptionId: data.stripeSubscriptionId },
    update: {
      plan: data.plan,
      status: data.status,
      currentPeriodEnd: data.currentPeriodEnd,
    },
    create: {
      stripeSubscriptionId: data.stripeSubscriptionId,
      stripeCustomerId: data.stripeCustomerId,
      plan: data.plan,
      status: data.status,
      currentPeriodEnd: data.currentPeriodEnd,
      user: {
        connect: connectUserByStripeCustomerId,
      },
    },
  });
};

const updateSubscriptionByStripeId = async (
  stripeSubscriptionId: string,
  data: UpdateSubscriptionInput
) => {
  return prisma.subscription.update({
    where: { stripeSubscriptionId },
    data,
  });
};

export { upsertSubscription, updateSubscriptionByStripeId };
export type { UpsertSubscriptionInput, UpdateSubscriptionInput };
