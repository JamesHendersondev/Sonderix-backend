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
import ErrorCodes from '@/shared/constants/error-codes';
import type { TypedRequestHandler } from '@/shared/types/express.types';
import AppError from '@/shared/utils/api-error';
import sendResponse from '@/shared/utils/response.util';

import type {
  LoginResponseDataType,
  LoginTfaResponseDataType,
  RegisterResponseDataType,
  SanitizedUserType,
} from '../types/response.type';

const register: TypedRequestHandler<RegisterUserInputType> = async (
  req,
  res,
  next
) => {
  try {
    const user: SanitizedUserType = await authService.registerUser(req.body);

    const responseData: RegisterResponseDataType = {
      email: user.email,
      name: user.name,
      role: user.role,
      isEmailVerified: false,
    };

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

    await authService.verifyEmail(token);

    sendResponse(res, 'S-AUTH.EMAIL_VERIFIED');
  } catch (error) {
    next(error);
  }
};

const login: TypedRequestHandler<LoginInputType> = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const loginResult = await authService.loginUser(email, password);

    if (loginResult.tfaRequired) {
      const responseData: LoginTfaResponseDataType = {
        tfaRequired: true,
        challengeToken: loginResult.challengeToken,
      };

      sendResponse(res, 'S-AUTH.LOGIN_TFA_REQUIRED', responseData);
      return;
    }

    const { accessToken, refreshToken, refreshExpires } = loginResult;

    const responseData: LoginResponseDataType = {
      tfaRequired: false,
      accessToken,
    };

    sendResponse(res, 'S-AUTH.LOGIN_SUCCESS', responseData, {
      setRefreshToken: {
        expires: refreshExpires,
        token: refreshToken,
      },
    });
  } catch (error) {
    next(error);
  }
};

const logout = async (req: Request, res: Response, next: NextFunction) => {
  try {
    await authService.loginOut(req.user.userId, req.user.sessionID);

    sendResponse(res, 'S-AUTH.LOGOUT_SUCCESS', undefined, {
      delRefreshToken: true,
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

    sendResponse(
      res,
      'S-AUTH.TFA_VERIFIED',
      { accessToken: accessToken },
      {
        setRefreshToken: {
          expires: refreshExpires,
          token: refreshToken,
        },
      }
    );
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
    sendResponse(res, 'S-AUTH.EMAIL_VERIFICATION_RESENT');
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

    sendResponse(
      res,
      'S-AUTH.SESSION_REFRESHED',
      { accessToken: accessToken },
      {
        setRefreshToken: {
          expires: refreshExpires,
          token: refreshToken,
        },
      }
    );
  } catch (error) {
    res.clearCookie(env.COOKIE_REFRESH_NAME, {
      httpOnly: true,
      secure: env.COOKIE_SECURE,
      sameSite: env.COOKIE_SAMESITE,
      path: env.COOKIE_REFRESH_PATH,
    });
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

    sendResponse(res, 'S-AUTH.CSRF_TOKEN_GENERATED', { csrfToken: csrfToken });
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
    sendResponse(res, 'S-AUTH.SESSIONS_LISTED', { sessions: sessions });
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

    return res.status(200).json({
      code: 'SESSION_REVOKED_SUCCESSFULLY',
      message: 'The user session was revoked successfully.',
    });

    /* sendResponse(res, 'S-AUTH.SESSION_REVOKED'); */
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
    sendResponse(res, 'S-AUTH.OTHER_SESSIONS_REVOKED');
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
