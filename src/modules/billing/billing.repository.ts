import prisma from '@/lib/prisma';
import ErrorCodes from '@/shared/constants/error-codes';
import AppError from '@/shared/utils/api-error';
import { Plan, Subscription, SubscriptionStatus } from '@prisma/client';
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
  try {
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
      operation: 'Find User By ID',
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
      operation: 'Find User By ID',
    });
  }
};

const updateStripeCustomerId = async (
  userid: string,
  stripeCustomerId: string
): Promise<void> => {
  try {
    await prisma.subscription.create({
      data: {
        userId: userid,
        stripeCustomerId,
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
      operation: 'Find User By ID',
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
      operation: 'Find Subscription By User ID',
    });
  }
};

export {
  upsertSubscription,
  updateSubscriptionByStripeId,
  updateStripeCustomerId,
  findSubscriptionByUserId,
};
export type { UpsertSubscriptionInput, UpdateSubscriptionInput };
