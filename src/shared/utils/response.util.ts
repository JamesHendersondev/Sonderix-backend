import type { Response } from 'express';

import { env } from '@/config/env';

import type { ApiResponse, SuccessPath } from '../constants/success-codes';
import successCodes from '../constants/success-codes';

const sendResponse = (
  res: Response,
  route: SuccessPath,
  additional: {
    data?: object;
    setRefreshToken: {
      token?: string;
      expires?: string;
    };
    delRefreshToken?: boolean;
  }
) => {
  const parts = route.split('.') as [string, string];
  const category = parts[0] as keyof typeof successCodes;
  const action = parts[1] as keyof (typeof successCodes)[typeof category];

  // eslint-disable-next-line security/detect-object-injection
  const successCode: ApiResponse = successCodes[category][action];

  if (additional.setRefreshToken.token && additional.setRefreshToken.expires) {
    res.cookie(env.COOKIE_REFRESH_NAME, additional.setRefreshToken.token, {
      httpOnly: true,
      secure: env.COOKIE_SECURE,
      sameSite: env.COOKIE_SAMESITE,
      path: env.COOKIE_REFRESH_PATH,
      maxAge: Math.max(
        0,
        new Date(additional.setRefreshToken.expires).getTime() - Date.now()
      ),
    });
  }

  if (additional.delRefreshToken) {
    res.cookie(env.COOKIE_REFRESH_NAME, '', {
      httpOnly: true,
      secure: env.COOKIE_SECURE,
      sameSite: env.COOKIE_SAMESITE,
      path: env.COOKIE_REFRESH_PATH,
      maxAge: -1,
    });
  }

  res.status(successCode.statusCode).json(
    additional.data
      ? {
          code: successCode.code,
          message: successCode.message,
          data: additional.data,
        }
      : {
          code: successCode.code,
          message: successCode.message,
        }
  );
};

export default sendResponse;
