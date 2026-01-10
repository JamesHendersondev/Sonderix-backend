import type { Role } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';

import ErrorCodes from '@/shared/constants/error-codes';
import AppError from '@/shared/utils/api-error';

type UserPayload = { role: Role; userId: string };

const authorizationMiddleware = (role: Role[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const user = req.user as UserPayload | undefined;

    if (!user || !user.role || !user.userId) {
      throw new AppError({
        message: ErrorCodes.GENERAL.FORBIDDEN.message,
        statusCode: ErrorCodes.GENERAL.FORBIDDEN.statusCode,
        isOperational: true,
        code: ErrorCodes.GENERAL.FORBIDDEN.code,
      });
    }

    if (!role.includes(user.role)) {
      throw new AppError({
        message: ErrorCodes.GENERAL.FORBIDDEN.message,
        statusCode: ErrorCodes.GENERAL.FORBIDDEN.statusCode,
        isOperational: true,
        code: ErrorCodes.GENERAL.FORBIDDEN.code,
      });
    }

    next();
  };
};

export default authorizationMiddleware;
