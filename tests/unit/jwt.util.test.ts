import type { Role } from '@prisma/client';
import jwt from 'jsonwebtoken';
import { describe, expect, it } from 'vitest';

import { env } from '@/config/env';
import ErrorCodes from '@/shared/constants/error-codes';
import AppError from '@/shared/utils/api-error';
import type { AccessTokenPayload } from '@/shared/utils/jwt';
import { signAccessToken, verifyAccessToken } from '@/shared/utils/jwt';

describe('Test Suite for jwt Functions', () => {
  it('Test Suite for `signAccessToken` and `verifyAccessToken`', () => {
    const sessionID = '3b7bfa2c-9c46-4a41-b4fc-51e2d34b6e1a';
    const role: Role = 'MEMBER';

    const signToken = signAccessToken(sessionID, role, 'normal');

    expect(signToken).toBeDefined();
    expect(typeof signToken).toBe('string');

    const verifyToken = verifyAccessToken(signToken);

    expect(verifyToken.sid).toBe(sessionID);
  });

  it('Test Case for Invalid Token', () => {
    try {
      verifyAccessToken('test');
    } catch (err) {
      expect(err).toBeInstanceOf(AppError);
      const e = err as AppError;
      expect(e.code).toBe(ErrorCodes.AUTH.INVALID_TOKEN.code);
      expect(e.message).toBe(ErrorCodes.AUTH.INVALID_TOKEN.message);
      expect(e.statusCode).toBe(ErrorCodes.AUTH.INVALID_TOKEN.statusCode);
    }
  });

  it('Test Case for Expired Token', () => {
    const sessionID = '3b7bfa2c-9c46-4a41-b4fc-51e2d34b6e1a';
    const role: Role = 'MEMBER';

    const payload: AccessTokenPayload = {
      iss: env.AUTH_ISSUER,
      aud: env.AUTH_AUDIENCE,
      sid: sessionID,
      role: role,
      jti: 'f6c7d4b2-3d6e-490f-9a72-16f54de5670a',
      iat: Math.floor(Date.now() / 1000),
      nbf: Math.floor(Date.now() / 1000),
      token_type: 'normal',
    };

    const privetKey = Buffer.from(
      env.JWT_PRIVATE_KEY_PEM_BASE64,
      'base64'
    ).toString('utf8');

    const expiredPayload = {
      ...payload,
      exp: Math.floor(Date.now() / 1000) - 10,
    };

    const expiredToken = jwt.sign(expiredPayload, privetKey, {
      algorithm: env.JWT_ALG,
      keyid: env.JWT_KID,
      noTimestamp: true,
    });

    try {
      verifyAccessToken(expiredToken);
    } catch (err) {
      expect(err).toBeInstanceOf(AppError);
      const e = err as AppError;
      expect(e.code).toBe(ErrorCodes.AUTH.TOKEN_EXPIRED.code);
      expect(e.message).toBe(ErrorCodes.AUTH.TOKEN_EXPIRED.message);
      expect(e.statusCode).toBe(ErrorCodes.AUTH.TOKEN_EXPIRED.statusCode);
    }
  });
});
