import { NextFunction, Request, Response } from 'express';
import ErrorCodes from '../constants/error-codes';
import AppError from '../utils/api-error';
import * as jwtUtils from '@/shared/utils/jwt';
import { Role } from '@prisma/client';

const authMiddleware = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers['authorization'];

  if (!authHeader) {
    throw new AppError({
      message: ErrorCodes.AUTH.MISSING_AUTH_HEADER.message,
      statusCode: ErrorCodes.AUTH.MISSING_AUTH_HEADER.statusCode,
      isOperational: true,
      code: ErrorCodes.AUTH.MISSING_AUTH_HEADER.code,
    });
  }

  const token = authHeader.split(' ')[1];
  const userPayload = jwtUtils.verifyToken(token);

  req.user = {
    role: userPayload.role as Role,
    userId: userPayload.userId,
  };

  next();
};

export default authMiddleware;
