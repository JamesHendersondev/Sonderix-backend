import * as authService from '@/modules/auth/auth.service';
import { SanitizedUser } from '@/modules/auth/auth.types';
import { TypedRequestHandler } from '@/shared/types/express.types';
import {
  RegisterUserInputType,
  VerifyEmailInputType,
  LoginInputType,
  resendEmailInputType,
  verify2faType,
} from '@/modules/auth/auth.dto';
import { env } from '@/config/env';
import { NextFunction, Request, Response } from 'express';
import AppError from '@/shared/utils/api-error';
import ErrorCodes from '@/shared/constants/error-codes';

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
    const responseData = {
      email: user.email,
      name: user.name,
      role: user.role,
      isemailVerified: false,
    };
    res
      .status(201)
      .json({ message: 'User registered successfully', data: responseData });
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

    await authService.verifyEmail(token.toString());

    res.status(200).json({ message: 'User verified successfully' });
  } catch (error) {
    next(error);
  }
};

const login: TypedRequestHandler<LoginInputType> = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const loginResult = await authService.loginUser(email, password);

    if (loginResult.tfaRequired) {
      const responseData = {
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

    const responseData = {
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
    await authService.loginOut(req.user.userId);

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
    const oldRefreshToken = req.cookies[env.COOKIE_REFRESH_NAME];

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

    res.status(200).json({
      message: 'A new verification email has been sent.',
    });
  } catch (error) {
    clearRefreshTokenCookie(res);
    next(error);
  }
};

const getCsrfToken = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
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

export {
  register,
  verifyEmail,
  login,
  logout,
  reSendEmailVerify,
  verify2fa,
  refreshSession,
  getCsrfToken,
};
