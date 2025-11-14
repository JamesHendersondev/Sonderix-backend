import type { Plan } from '@prisma/client';
import { SubscriptionStatus } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';

import { billingRepository } from '@/modules/billing/billing.repository';
import ErrorCodes from '@/shared/constants/error-codes';
import AppError from '@/shared/utils/api-error';

const checkSubscription = (allowedPlans: Plan[]) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    const userId = req.user?.userId;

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

    if (!subscription) {
      throw new AppError({
        message: 'A paid subscription is required to access this resource.',
        statusCode: ErrorCodes.BILLING.INSUFFICIENT_SUBSCRIPTION.statusCode,
        isOperational: true,
        code: ErrorCodes.BILLING.INSUFFICIENT_SUBSCRIPTION.code,
      });
    }

    if (subscription.status !== SubscriptionStatus.ACTIVE) {
      throw new AppError({
        message: 'Your subscription is not active.',
        statusCode: ErrorCodes.BILLING.SUBSCRIPTION_EXPIRED.statusCode,
        isOperational: true,
        code: ErrorCodes.BILLING.SUBSCRIPTION_EXPIRED.code,
      });
    }

    if (!allowedPlans.includes(subscription.plan)) {
      throw new AppError({
        message: 'You must upgrade your plan to access this feature.',
        statusCode: ErrorCodes.BILLING.INSUFFICIENT_SUBSCRIPTION.statusCode,
        isOperational: true,
        code: ErrorCodes.BILLING.INSUFFICIENT_SUBSCRIPTION.code,
      });
    }

    next();
  };
};

export default checkSubscription;
