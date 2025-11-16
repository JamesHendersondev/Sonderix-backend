import type { NextFunction, Request, Response } from 'express';

import { env } from '@/config/env';
import type {
  LoginInputType,
  RegisterUserInputType,
  resendEmailInputType,
  verify2faType,
  VerifyEmailInputType,
} from '@/modules/auth/auth.dto';
import * as authService from '@/modules/auth/auth.service';
import type {
  LoginResponseData,
  LoginTfaResponseData,
  RegisterResponseData,
  SanitizedUser,
} from '@/modules/auth/auth.types';
import ErrorCodes from '@/shared/constants/error-codes';
import type { TypedRequestHandler } from '@/shared/types/express.types';
import AppError from '@/shared/utils/api-error';
import sendResponse from '@/shared/utils/response.util';

const clearRefreshTokenCookie = (res: Response) => {
  res.cookie(env.COOKIE_REFRESH_NAME, '', {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAMESITE,
    path: env.COOKIE_REFRESH_PATH,
    maxAge: -1,
  });
};

const register: TypedRequestHandler<RegisterUserInputType> = async (
  req,
  res,
  next
) => {
  try {
    const user: SanitizedUser = await authService.registerUser(req.body);

    const responseData: RegisterResponseData = {
      email: user.email,
      name: user.name,
      role: user.role,
      isEmailVerified: false,
    };

    /*  res
      .status(201)
      .json({ message: 'User registered successfully', data: responseData }); */

    sendResponse(res, 'S-AUTH.REGISTER', responseData);
  } catch (error) {
    next(error);
  }
};

const verifyEmail: TypedRequestHandler<VerifyEmailInputType> = async (
  req,
  res,
  next
) => {
  try {
    const { token } = req.query;
    if (!token) {
      return res.status(400).json({ message: 'Token not found' });
    }

    await authService.verifyEmail(token);

    res.status(200).json({ message: 'User verified successfully' });

    /* sendResponse(res, 'S-AUTH.EMAIL_VERIFIED'); */
  } catch (error) {
    next(error);
  }
};

const login: TypedRequestHandler<LoginInputType> = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const loginResult = await authService.loginUser(email, password);

    if (loginResult.tfaRequired) {
      const responseData: LoginTfaResponseData = {
        tfaRequired: true,
        accessToken: loginResult.challengeToken,
        challengeToken: loginResult.challengeToken,
      };

      res.status(200).json({
        message: 'Password verified. Please complete the second factor',
        data: responseData,
      });
      return;
    }

    const { accessToken, refreshToken, refreshExpires } = loginResult;

    res.cookie(env.COOKIE_REFRESH_NAME, refreshToken, {
      httpOnly: true,
      secure: env.COOKIE_SECURE,
      sameSite: env.COOKIE_SAMESITE,
      path: env.COOKIE_REFRESH_PATH,
      maxAge: Math.max(0, new Date(refreshExpires).getTime() - Date.now()),
    });

    const responseData: LoginResponseData = {
      tfaRequired: false,
      accessToken,
    };

    res.status(200).json({
      message: 'User Login Successfully',
      data: responseData,
    });
  } catch (error) {
    next(error);
  }
};

const logout = async (req: Request, res: Response, next: NextFunction) => {
  try {
    await authService.loginOut(req.user.userId, req.user.sessionID);

    clearRefreshTokenCookie(res);

    res.status(200).json({
      message: 'user logout Successfully.',
    });
  } catch (error) {
    next(error);
  }
};

const verify2fa: TypedRequestHandler<verify2faType> = async (
  req,
  res,
  next
) => {
  try {
    const { challengeToken, tfaCode } = req.body;

    const { accessToken, refreshToken, refreshExpires } =
      await authService.verifyTfaLogin(challengeToken, tfaCode);

    res.cookie(env.COOKIE_REFRESH_NAME, refreshToken, {
      httpOnly: true,
      secure: env.COOKIE_SECURE,
      sameSite: env.COOKIE_SAMESITE,
      path: env.COOKIE_REFRESH_PATH,
      maxAge: Math.max(0, new Date(refreshExpires).getTime() - Date.now()),
    });
    res.status(200).json({
      message: 'Two-factor authentication successful. Login complete.',
      accessToken: accessToken,
    });
  } catch (error) {
    next(error);
  }
};

const reSendEmailVerify: TypedRequestHandler<resendEmailInputType> = async (
  req,
  res,
  next
) => {
  try {
    const { email } = req.body;
    await authService.resendVerificationEmail(email);
    res.status(200).json({
      message: 'A new verification email has been sent.',
    });
  } catch (error) {
    next(error);
  }
};

const refreshSession = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const oldRefreshToken = req.cookies[env.COOKIE_REFRESH_NAME] as string;

    const { accessToken, refreshToken, refreshExpires } =
      await authService.sessionRefresh(oldRefreshToken);

    res.cookie(env.COOKIE_REFRESH_NAME, refreshToken, {
      httpOnly: true,
      secure: env.COOKIE_SECURE,
      sameSite: env.COOKIE_SAMESITE,
      path: env.COOKIE_REFRESH_PATH,
      maxAge: Math.max(0, new Date(refreshExpires).getTime() - Date.now()),
    });

    res.status(200).json({
      message: 'Session refreshed successfully. New access token issued.',
      accessToken: accessToken,
    });
  } catch (error) {
    clearRefreshTokenCookie(res);
    next(error);
  }
};

const getCsrfToken = (req: Request, res: Response, next: NextFunction) => {
  try {
    const csrfToken = req.csrfToken?.();
    if (!csrfToken) {
      throw new AppError({
        message: ErrorCodes.GENERAL.UNEXPECTED_ERROR.message,
        statusCode: ErrorCodes.GENERAL.UNEXPECTED_ERROR.statusCode,
        isOperational: false,
        code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
      });
    }
    res.status(200).json({ csrfToken });
  } catch (error) {
    next(error);
  }
};

const listSessions = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const { userId, sessionID } = req.user;
    const sessions = await authService.listUserSessions(userId, sessionID);
    res.status(200).json({ sessions });
  } catch (error) {
    next(error);
  }
};

const revokeSession = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const { userId } = req.user;
    const { sessionId } = req.params;

    if (!sessionId) {
      throw new AppError({
        message: ErrorCodes.AUTH.SESSION_ID_REQUIRED.message,
        statusCode: ErrorCodes.AUTH.SESSION_ID_REQUIRED.statusCode,
        isOperational: false,
        code: ErrorCodes.AUTH.SESSION_ID_REQUIRED.code,
      });
    }
    await authService.revokeSession(sessionId, userId);

    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

const revokeAllOtherSessions = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const { userId, sessionID } = req.user;

    await authService.revokeAllOtherSessions(userId, sessionID);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

export {
  getCsrfToken,
  listSessions,
  login,
  logout,
  refreshSession,
  register,
  reSendEmailVerify,
  revokeAllOtherSessions,
  revokeSession,
  verify2fa,
  verifyEmail,
};
