import type { Response } from 'express';

import { env } from '@/config/env';
import type {
  ApiResponse,
  SuccessPath,
} from '@/shared/constants/success-codes';
import successCodes from '@/shared/constants/success-codes';

interface SetRefreshTokenOptions {
  token: string;
  expires: Date;
}

interface ResponseOptions {
  data?: object;
  setRefreshToken?: SetRefreshTokenOptions;
  delRefreshToken?: boolean;
}

const sendResponse = (
  res: Response,
  route: SuccessPath,
  options: ResponseOptions = {}
) => {
  const { data, setRefreshToken, delRefreshToken } = options;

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
