import { doubleCsrf } from 'csrf-csrf';
import type { Request } from 'express';

import { env } from '@/config/env';
import ErrorCodes from '@/shared/constants/error-codes';

const { doubleCsrfProtection, invalidCsrfTokenError } = doubleCsrf({
  getSecret: () => env.REFRESH_TOKEN_PEPPER,
  getSessionIdentifier: (req: Request) => {
    const authHeader = req.get('Authorization');
    if (authHeader?.startsWith('Bearer ')) {
      return authHeader.substring('Bearer '.length);
    }
    return req.ip ?? 'anonymous';
  },
  cookieName: '_csrf',
  cookieOptions: {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: env.COOKIE_SAMESITE,
    path: '/',
  },
  getCsrfTokenFromRequest: (req) => req.get('X-CSRF-Token'),
  errorConfig: {
    statusCode: ErrorCodes.VALIDATION.INVALID_CSRF_TOKEN.statusCode,
    message: ErrorCodes.VALIDATION.INVALID_CSRF_TOKEN.message,
    code: ErrorCodes.VALIDATION.INVALID_CSRF_TOKEN.code,
  },
  skipCsrfProtection: (req) => {
    const method = req.method?.toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      return true;
    }
    return !req.get('Authorization');
  },
});

export { doubleCsrfProtection as csrfProtection, invalidCsrfTokenError };
