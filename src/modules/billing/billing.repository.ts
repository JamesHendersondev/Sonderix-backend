import prisma from '@/lib/prisma';
import ErrorCodes from '@/shared/constants/error-codes';
import AppError from '@/shared/utils/api-error';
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

const upsertSubscription = async (data: UpsertSubscriptionInput) => {
  try {
    return prisma.subscription.upsert({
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
  } catch (err: unknown) {
    if (err instanceof AppError) {
      throw err;
    }
    const original = err instanceof Error ? err : new Error(String(err));
    throw new AppError({
      message: ErrorCodes.GENERAL.UNEXPECTED_ERROR.message,
      statusCode: ErrorCodes.GENERAL.UNEXPECTED_ERROR.statusCode,
      isOperational: false,
      originalError: original,
      isUnExpectedError: true,
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
      operation: 'upsertSubscription',
    });
  }
};

const updateSubscriptionByStripeId = async (
  stripeSubscriptionId: string,
  data: UpdateSubscriptionInput
) => {
  try {
    return prisma.subscription.update({
      where: { stripeSubscriptionId },
      data,
    });
  } catch (err: unknown) {
    if (err instanceof AppError) {
      throw err;
    }
    const original = err instanceof Error ? err : new Error(String(err));
    throw new AppError({
      message: ErrorCodes.GENERAL.UNEXPECTED_ERROR.message,
      statusCode: ErrorCodes.GENERAL.UNEXPECTED_ERROR.statusCode,
      isOperational: false,
      originalError: original,
      isUnExpectedError: true,
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
      operation: 'updateSubscriptionByStripeId',
    });
  }
};

const findSubscriptionByUserId = async (
  userId: string
): Promise<Subscription | null> => {
  try {
    return prisma.subscription.findUnique({
      where: { userId },
    });
  } catch (err: unknown) {
    if (err instanceof AppError) {
      throw err;
    }
    const original = err instanceof Error ? err : new Error(String(err));
    throw new AppError({
      message: ErrorCodes.GENERAL.UNEXPECTED_ERROR.message,
      statusCode: ErrorCodes.GENERAL.UNEXPECTED_ERROR.statusCode,
      isOperational: false,
      originalError: original,
      isUnExpectedError: true,
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
      operation: 'findSubscriptionByUserId',
    });
  }
};

export {
  upsertSubscription,
  updateSubscriptionByStripeId,
  findSubscriptionByUserId,
};
export type { UpsertSubscriptionInput, UpdateSubscriptionInput };
