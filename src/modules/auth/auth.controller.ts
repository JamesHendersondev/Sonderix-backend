import type { NextFunction, Request, Response } from 'express';
import type { Profile } from 'passport-google-oauth20';
import { inject, injectable } from 'tsyringe';

import { env } from '@/config/env';
import type {
  LoginInputType,
  MagicLoginRequestInputType,
  RegisterUserInputType,
  resendEmailInputType,
  verify2faType,
  VerifyEmailGetType,
  VerifyEmailPostType,
  VerifyMagicLinkInputType,
  VerifyRecoveryCodeInputType,
} from '@/modules/auth/auth.dto';
import { AuthService } from '@/modules/auth/auth.service';
import type {
  LoginResponseDataType,
  LoginTfaResponseDataType,
  RegisterResponseDataType,
  SanitizedUserType,
} from '@/modules/types/response.type';
import ErrorCodes from '@/shared/constants/error-codes';
import type { TypedRequestHandler } from '@/shared/types/express.types';
import AppError from '@/shared/utils/api-error';
import { BaseController } from '@/shared/utils/base-controller';

@injectable()
class AuthController extends BaseController {
  constructor(@inject(AuthService) private readonly authService: AuthService) {
    super();
  }

  public register: TypedRequestHandler<RegisterUserInputType> = async (
    req,
    res,
    next
  ) => {
    try {
      const user: SanitizedUserType = await this.authService.registerUser(
        req.body,
        req.id as string
      );

      const responseData: RegisterResponseDataType = {
        email: user.email,
        name: user.name,
        role: user.role,
        isEmailVerified: false,
      };

      this.response(res, 'S-AUTH.REGISTER', responseData);
    } catch (error) {
      next(error);
    }
  };

  public verifyEmailGet: TypedRequestHandler<VerifyEmailGetType> = async (
    req,
    res,
    next
  ) => {
    try {
      const { token } = req.query;

      if (typeof token !== 'string') {
        throw new AppError('E-AUTH.INVALID_VERIFICATION_TOKEN');
      }

      const results = await this.authService.verifyEmailWithToken(
        token,
        req.ip as string
      );

      if (results.passwordResetAccessToken && results.userIdentifier) {
        const responseData = {
          passwordResetRequired: true,
          passwordResetAccessToken: results.passwordResetAccessToken,
          userIdentifier: results.userIdentifier,
        };

        this.response(res, 'S-AUTH.PASSWORD_RESET_REQUIRED', responseData);
        return;
      }

      this.response(res, 'S-AUTH.EMAIL_VERIFIED');
    } catch (error) {
      next(error);
    }
  };

  public verifyEmailPost: TypedRequestHandler<VerifyEmailPostType> = async (
    req,
    res,
    next
  ) => {
    try {
      const { totp, email } = req.body;

      const results = await this.authService.verifyEmailWithTotp(
        email,
        totp,
        req.ip as string
      );

      if (results.passwordResetAccessToken && results.userIdentifier) {
        const responseData = {
          passwordResetRequired: true,
          passwordResetAccessToken: results.passwordResetAccessToken,
          userIdentifier: results.userIdentifier,
        };

        this.response(res, 'S-AUTH.PASSWORD_RESET_REQUIRED', responseData);
        return;
      }

      this.response(res, 'S-AUTH.EMAIL_VERIFIED');
    } catch (error) {
      next(error);
    }
  };

  public login: TypedRequestHandler<LoginInputType> = async (
    req,
    res,
    next
  ) => {
    try {
      const { email, password } = req.body;

      const loginResult = await this.authService.loginUser(
        email,
        password,
        req.ip as string,
        req.id as string
      );

      if (loginResult.ADAPTIVE_LOGIN) {
        const responseData = {
          adaptiveOtpRequired: true,
          userIdentifier: loginResult.ADAPTIVE_LOGIN.userIdentifier,
        };

        this.response(res, 'S-AUTH.FULL_VERIFICATION_REQUIRED', responseData);
        return;
      }

      if (loginResult.RESET_PASSWORD.passwordResetAccessToken) {
        const responseData = {
          passwordResetRequired: true,
          passwordResetAccessToken:
            loginResult.RESET_PASSWORD.passwordResetAccessToken,
          userIdentifier: loginResult.RESET_PASSWORD.userIdentifier,
        };

        this.response(res, 'S-AUTH.PASSWORD_RESET_REQUIRED', responseData);
        return;
      }

      if (loginResult.TFA_Required) {
        const responseData: LoginTfaResponseDataType = {
          tfaRequired: true,
          challengeToken: loginResult.TFA_Required.challengeToken,
        };

        this.response(res, 'S-AUTH.LOGIN_TFA_REQUIRED', responseData);
        return;
      }

      if (loginResult.TFA_NOT_Required) {
        const responseData: LoginResponseDataType = {
          tfaRequired: false,
          accessToken: loginResult.TFA_NOT_Required.accessToken,
        };

        this.response(res, 'S-AUTH.LOGIN_SUCCESS', responseData, {
          setRefreshToken: {
            expires: loginResult.TFA_NOT_Required.refreshExpires,
            token: loginResult.TFA_NOT_Required.refreshToken,
          },
        });
        return;
      }
    } catch (error) {
      next(error);
    }
  };

  public logout = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = req.user as { userId: string; sessionID: string };
      await this.authService.loginOut(user.userId, user.sessionID);

      this.response(res, 'S-AUTH.LOGOUT_SUCCESS', undefined, {
        delRefreshToken: true,
      });
    } catch (error) {
      next(error);
    }
  };

  public verify2fa: TypedRequestHandler<verify2faType> = async (
    req,
    res,
    next
  ) => {
    try {
      const { challengeToken, tfaCode } = req.body;

      const { accessToken, refreshToken, refreshExpires } =
        await this.authService.verifyTfaLogin(
          challengeToken,
          tfaCode,
          req.ip as string
        );

      this.response(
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

  public reSendEmailVerify: TypedRequestHandler<resendEmailInputType> = async (
    req,
    res,
    next
  ) => {
    try {
      const { type, email } = req.body;
      if (type === 'emailVerification') {
        await this.authService.resendVerificationEmail(email, req.id as string);
        this.response(res, 'S-AUTH.EMAIL_VERIFICATION_RESENT');
      }
      if (type === 'AdaptiveEmailVerification') {
        await this.authService.resendAdaptiveVerificationEmail(
          email,
          req.id as string
        );
        this.response(res, 'S-AUTH.ACCOUNT_LOCK_STATUS_CHECK');
      }
    } catch (error) {
      next(error);
    }
  };

  public refreshSession = async (
    req: Request,
    res: Response,
    next: NextFunction
  ) => {
    try {
      const oldRefreshToken = req.cookies[env.COOKIE_REFRESH_NAME] as string;

      const { accessToken, refreshToken, refreshExpires } =
        await this.authService.sessionRefresh(
          req.ip as string,
          oldRefreshToken
        );

      this.response(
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

  public getCsrfToken = (req: Request, res: Response, next: NextFunction) => {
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

      this.response(res, 'S-AUTH.CSRF_TOKEN_GENERATED', {
        csrfToken: csrfToken,
      });
    } catch (error) {
      next(error);
    }
  };

  public listSessions = async (
    req: Request,
    res: Response,
    next: NextFunction
  ) => {
    try {
      const { userId, sessionID } = req.user as {
        userId: string;
        sessionID: string;
      };
      const sessions = await this.authService.listUserSessions(
        userId,
        sessionID
      );
      this.response(res, 'S-AUTH.SESSIONS_LISTED', { sessions: sessions });
    } catch (error) {
      next(error);
    }
  };

  public revokeSession = async (
    req: Request,
    res: Response,
    next: NextFunction
  ) => {
    try {
      const { userId } = req.user as { userId: string };
      const { sessionId } = req.params;

      if (!sessionId || typeof sessionId !== 'string') {
        throw new AppError({
          message: ErrorCodes.AUTH.SESSION_ID_REQUIRED.message,
          statusCode: ErrorCodes.AUTH.SESSION_ID_REQUIRED.statusCode,
          isOperational: false,
          code: ErrorCodes.AUTH.SESSION_ID_REQUIRED.code,
        });
      }
      await this.authService.revokeSession(sessionId, userId);

      this.response(res, 'S-AUTH.SESSION_REVOKED');
    } catch (error) {
      next(error);
    }
  };
  public revokeAllOtherSessions = async (
    req: Request,
    res: Response,
    next: NextFunction
  ) => {
    try {
      const { userId, sessionID } = req.user as {
        userId: string;
        sessionID: string;
      };

      await this.authService.revokeAllOtherSessions(userId, sessionID);
      this.response(res, 'S-AUTH.OTHER_SESSIONS_REVOKED');
    } catch (error) {
      next(error);
    }
  };

  public verifyRecoveryCode: TypedRequestHandler<VerifyRecoveryCodeInputType> =
    async (req, res, next) => {
      try {
        const { email, recoveryCode } = req.body;

        const { accessToken, refreshToken, refreshExpires } =
          await this.authService.loginWithRecoveryCode(
            email,
            recoveryCode,
            req.ip as string
          );

        this.response(
          res,
          'S-AUTH.LOGIN_SUCCESS',
          {
            tfaRequired: false,
            accessToken,
          },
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

  public googleCallback = async (
    req: Request,
    res: Response,
    next: NextFunction
  ) => {
    try {
      const profile = req.user as Profile;

      if (!profile || !profile.emails || !profile.emails[0]) {
        throw new AppError({
          message: 'Failed to retrieve user email from Google',
          statusCode: 400,
          code: 'OAUTH_EMAIL_MISSING',
        });
      }

      const { accessToken, refreshToken, refreshExpires } =
        await this.authService.handleSocialLogin(
          'google',
          {
            email: profile.emails[0].value,
            name: profile.displayName,
            providerAccountId: profile.id,
            picture: profile.photos?.[0]?.value,
          },
          req.ip as string
        );

      const expiresDate = new Date(refreshExpires);
      const maxAge = Math.max(0, expiresDate.getTime() - Date.now());

      res.cookie(env.COOKIE_REFRESH_NAME, refreshToken, {
        httpOnly: true,
        secure: env.COOKIE_SECURE,
        sameSite: env.COOKIE_SAMESITE,
        path: env.COOKIE_REFRESH_PATH,
        maxAge,
      });

      // Fix: Ensure no double slashes in redirect URL
      const frontendUrl = env.FRONTEND_URL.endsWith('/')
        ? env.FRONTEND_URL.slice(0, -1)
        : env.FRONTEND_URL;

      res.redirect(`${frontendUrl}/auth/callback?token=${accessToken}`);
    } catch (error) {
      next(error);
    }
  };

  public requestMagicLink: TypedRequestHandler<MagicLoginRequestInputType> =
    async (req, res, next) => {
      try {
        const { email } = req.body;
        await this.authService.requestMagicLink(email, req.id as string);
        this.response(res, 'S-AUTH.MAGIC_LINK_SENT');
      } catch (error) {
        next(error);
      }
    };

  public verifyMagicLink: TypedRequestHandler<VerifyMagicLinkInputType> =
    async (req, res, next) => {
      try {
        const { token } = req.body;
        const { accessToken, refreshToken, refreshExpires } =
          await this.authService.verifyMagicLink(token, req.ip as string);

        this.response(
          res,
          'S-AUTH.LOGIN_SUCCESS',
          {
            tfaRequired: false,
            accessToken,
          },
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
}

export { AuthController };
