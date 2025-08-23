import { NextFunction, Request, Response } from 'express';
import ErrorCodes from '../constants/error-codes';
import AppError from '../utils/api-error';
import * as jwtUtils from '@/shared/utils/jwt';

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
      isOperational: false,
      code: ErrorCodes.AUTH.MISSING_AUTH_HEADER.code,
    });
  }

  const token = authHeader.split(' ')[1];
  const userPayload = jwtUtils.verifyToken(token);

  req.user = userPayload;

  next();
};

export default authMiddleware;
