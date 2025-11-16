/* eslint-disable */

import type { Response } from 'express';

import { env } from '@/config/env';
import type {
  ApiResponse,
  SuccessPath,
} from '@/shared/constants/success-codes';
import successCodes from '@/shared/constants/success-codes';

// API Route specific Response Types:

import type {
  CsrfGenerateResponseData,
  ListSessionsResponseData,
  LoginResponseData,
  LoginTfaResponseData,
  RegisterResponseData,
  SessionRefreshedResponseData,
  TfaVerifiedResponseData,
} from '@/modules/auth/auth.types';

interface SetRefreshTokenOptions {
  token: string;
  expires: Date;
}

interface ResponseOptions {
  setRefreshToken?: SetRefreshTokenOptions;
  delRefreshToken?: boolean;
}

type RegisterRequiredData = 'S-AUTH.REGISTER';
type LoginRequiredData = 'S-AUTH.LOGIN_SUCCESS';
type LoginTfaRequiredData = 'S-AUTH.LOGIN_TFA_REQUIRED';
type TfaVerifiedRequiredData = 'S-AUTH.TFA_VERIFIED';
type SessionRefreshRequiredData = 'S-AUTH.SESSION_REFRESHED';
type CsrfGeneratedRequiredData = 'S-AUTH.CSRF_TOKEN_GENERATED';
type ListSessionsRequiredData = 'S-AUTH.SESSIONS_LISTED';

type requiredParams<T extends SuccessPath> =
  // AUTH
  T extends RegisterRequiredData
    ? [route: T, data: RegisterResponseData, options?: ResponseOptions]
    : T extends LoginRequiredData
      ? [route: T, data: LoginResponseData, options?: ResponseOptions]
      : T extends LoginTfaRequiredData
        ? [route: T, data: LoginTfaResponseData, options?: ResponseOptions]
        : T extends TfaVerifiedRequiredData
          ? [route: T, data: TfaVerifiedResponseData, options?: ResponseOptions]
          : T extends SessionRefreshRequiredData
            ? [
                route: T,
                data: SessionRefreshedResponseData,
                options?: ResponseOptions,
              ]
            : T extends CsrfGeneratedRequiredData
              ? [
                  route: T,
                  data: CsrfGenerateResponseData,
                  options?: ResponseOptions,
                ]
              : T extends ListSessionsRequiredData
                ? [
                    route: T,
                    data: ListSessionsResponseData,
                    options?: ResponseOptions,
                  ]
                : [route: T, data?: object, options?: ResponseOptions];

const sendResponse = <T extends SuccessPath>(
  res: Response,
  ...args: requiredParams<T>
) => {
  const [route, data, options] = args;
  const { setRefreshToken, delRefreshToken } = options || {};

  const parts = route.split('.') as [string, string];
  const [category, action] = parts;
  const categoryObj = successCodes[category as keyof typeof successCodes];
  const successCode = categoryObj?.[
    action as keyof typeof categoryObj
  ] as ApiResponse;

  if (setRefreshToken) {
    const expiresDate = new Date(setRefreshToken.expires);
    const maxAge = Math.max(0, expiresDate.getTime() - Date.now());

    if (!isNaN(expiresDate.getTime()) && maxAge > 0) {
      res.cookie(env.COOKIE_REFRESH_NAME, setRefreshToken.token, {
        httpOnly: true,
        secure: env.COOKIE_SECURE,
        sameSite: env.COOKIE_SAMESITE,
        path: env.COOKIE_REFRESH_PATH,
        maxAge,
      });
    }
  }

  if (delRefreshToken) {
    res.clearCookie(env.COOKIE_REFRESH_NAME, {
      httpOnly: true,
      secure: env.COOKIE_SECURE,
      sameSite: env.COOKIE_SAMESITE,
      path: env.COOKIE_REFRESH_PATH,
    });
  }

  const response: { code: string; message: string; data?: object } = {
    code: successCode.code,
    message: successCode.message,
  };

  if (data) {
    response.data = data;
  }

  return res.status(successCode.statusCode).json(response);
};

export default sendResponse;
