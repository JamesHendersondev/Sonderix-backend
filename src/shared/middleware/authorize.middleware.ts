import { NextFunction, Request, Response } from 'express';
import ErrorCodes from '@/shared/constants/error-codes';
import AppError from '@/shared/utils/api-error';
import { Role } from '@prisma/client';

const authorizationMiddleware = (role: Role[]) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (!req.user.role || !req.user.userId) {
      throw new AppError({
        message: ErrorCodes.GENERAL.FORBIDDEN.message,
        statusCode: ErrorCodes.GENERAL.FORBIDDEN.statusCode,
        isOperational: true,
        code: ErrorCodes.GENERAL.FORBIDDEN.code,
      });
    }

    if (!role.includes(req.user.role)) {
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
