import type { NextFunction, Request, Response } from 'express';
import { container } from 'tsyringe';

import { env } from '@/config/env';
import { AuthRepository } from '@/modules/auth/auth.repository';
import ErrorCodes from '@/shared/constants/error-codes';
import AppError from '@/shared/utils/api-error';
import * as jwtUtils from '@/shared/utils/jwt';

const authRepository = container.resolve(AuthRepository);

const authMiddleware = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.get('Authorization');
  const refreshToken = req.cookies[env.COOKIE_REFRESH_NAME] as
    | string
    | undefined;

  if (!authHeader && !refreshToken) {
    throw new AppError({
      message: ErrorCodes.GENERAL.UNAUTHORIZED.message,
      statusCode: ErrorCodes.GENERAL.UNAUTHORIZED.statusCode,
      isOperational: true,
      code: ErrorCodes.GENERAL.UNAUTHORIZED.code,
    });
  }

  if (!authHeader) {
    throw new AppError({
      message: ErrorCodes.AUTH.ACCESS_TOKEN_MISSING_BUT_REFRESH_PRESENT.message,
      statusCode:
        ErrorCodes.AUTH.ACCESS_TOKEN_MISSING_BUT_REFRESH_PRESENT.statusCode,
      isOperational: true,
      code: ErrorCodes.AUTH.ACCESS_TOKEN_MISSING_BUT_REFRESH_PRESENT.code,
    });
  }

  const token = authHeader.split(' ')[1];
  const userPayload = jwtUtils.verifyAccessToken(token);

  if (
    userPayload.token_type == 'passwordReset' &&
    (req.method !== 'GET' || !req.path.endsWith('/csrf-token'))
  ) {
    return res.status(ErrorCodes.AUTH.PASSWORD_RESET_REQUIRED.statusCode).json({
      message: ErrorCodes.AUTH.PASSWORD_RESET_REQUIRED.message,
      code: ErrorCodes.AUTH.PASSWORD_RESET_REQUIRED.code,
      passwordResetAccessToken: token,
    });
  }

  const session = await authRepository.findSessionBySessionId(userPayload.sid);

  if (!session) {
    throw new AppError({
      message: ErrorCodes.AUTH.SESSION_NOT_FOUND.message,
      statusCode: ErrorCodes.AUTH.SESSION_NOT_FOUND.statusCode,
      isOperational: true,
      code: ErrorCodes.AUTH.SESSION_NOT_FOUND.code,
    });
  }

  req.user = {
    role: userPayload.role,
    userId: session?.userId,
    sessionID: session.id,
  };

  next();
};

export default authMiddleware;
