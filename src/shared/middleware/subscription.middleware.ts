import type { Plan } from '@prisma/client';
import { SubscriptionStatus } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { container } from 'tsyringe';

import { BillingRepository } from '@/modules/billing/billing.repository';
import ErrorCodes from '@/shared/constants/error-codes';
import AppError from '@/shared/utils/api-error';

const billingRepository = container.resolve(BillingRepository);

const checkSubscription = (allowedPlans: Plan[]) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    const user = req.user as { userId: string } | undefined;
    const userId = user?.userId;

    if (!userId) {
      throw new AppError({
        message: ErrorCodes.GENERAL.FORBIDDEN.message,
        statusCode: ErrorCodes.GENERAL.FORBIDDEN.statusCode,
        isOperational: true,
        code: ErrorCodes.GENERAL.FORBIDDEN.code,
      });
    }

    const subscription =
      await billingRepository.findSubscriptionByUserId(userId);

    if (!subscription || !allowedPlans.includes(subscription.plan)) {
      throw new AppError({
        message: ErrorCodes.BILLING.INSUFFICIENT_SUBSCRIPTION.message,
        statusCode: ErrorCodes.BILLING.INSUFFICIENT_SUBSCRIPTION.statusCode,
        isOperational: true,
        code: ErrorCodes.BILLING.INSUFFICIENT_SUBSCRIPTION.code,
      });
    }

    if (subscription.status !== SubscriptionStatus.ACTIVE) {
      throw new AppError({
        message: ErrorCodes.BILLING.SUBSCRIPTION_EXPIRED.message,
        statusCode: ErrorCodes.BILLING.SUBSCRIPTION_EXPIRED.statusCode,
        isOperational: true,
        code: ErrorCodes.BILLING.SUBSCRIPTION_EXPIRED.code,
      });
    }

    next();
  };
};

export default checkSubscription;
