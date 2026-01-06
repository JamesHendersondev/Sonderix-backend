import type { Role } from '@prisma/client';
import { randomUUID } from 'crypto';
import type { SignOptions } from 'jsonwebtoken';
import jwt from 'jsonwebtoken';

import { env } from '@/config/env';
import ErrorCodes from '@/shared/constants/error-codes';
import AppError from '@/shared/utils/api-error';

let cachedPrivateKey: string | null = null;
let cachedPublicKey: string | null = null;

const getPrivateKey = (): string => {
  if (!cachedPrivateKey) {
    cachedPrivateKey = Buffer.from(
      env.JWT_PRIVATE_KEY_PEM_BASE64,
      'base64'
    ).toString('utf8');
  }
  return cachedPrivateKey;
};

const getPublicKey = (): string => {
  if (!cachedPublicKey) {
    cachedPublicKey = Buffer.from(
      env.JWT_PUBLIC_KEY_PEM_BASE64,
      'base64'
    ).toString('utf8');
  }
  return cachedPublicKey;
};

type TokenType = 'normal' | 'temporary' | 'passwordReset' | 'adaptiveValidate';

export interface AccessTokenPayload {
  iss: string; // issuer
  aud: string; // audience
  sid: string; // session id
  role: Role; // role of the user
  jti: string; // unique token id
  iat: number; // issued at (epoch seconds)
  nbf: number; // not before (epoch seconds)
  token_type: TokenType; // type of token
}

const signAccessToken = (
  sessionId: string,
  role: Role,
  type: TokenType = 'normal'
) => {
  const payload: AccessTokenPayload = {
    iss: env.AUTH_ISSUER,
    aud: env.AUTH_AUDIENCE,
    sid: sessionId,
    role,
    jti: randomUUID(),
    iat: Math.floor(Date.now() / 1000),
    nbf: Math.floor(Date.now() / 1000),
    token_type: type,
  };

  let expiresIn: SignOptions['expiresIn'];
  switch (type) {
    case 'temporary':
      expiresIn = 180;
      break;
    case 'passwordReset':
      expiresIn = 600;
      break;
    case 'adaptiveValidate':
      expiresIn = 300;
      break;
    case 'normal':
    default:
      expiresIn = env.ACCESS_TOKEN_TTL;
      break;
  }

  const privateKey = getPrivateKey();

  return jwt.sign(payload, privateKey, {
    algorithm: env.JWT_ALG,
    keyid: env.JWT_KID,
    expiresIn,
  });
};

const verifyAccessToken = (token: string) => {
  try {
    const publicKey = getPublicKey();
    return jwt.verify(token, publicKey, {
      algorithms: [env.JWT_ALG],
      issuer: env.AUTH_ISSUER,
      audience: env.AUTH_AUDIENCE,
    }) as AccessTokenPayload;
  } catch (err: unknown) {
    if (err instanceof AppError) {
      throw err;
    } else if (err instanceof jwt.TokenExpiredError) {
      throw new AppError({
        message: ErrorCodes.AUTH.TOKEN_EXPIRED.message,
        statusCode: ErrorCodes.AUTH.TOKEN_EXPIRED.statusCode,
        isOperational: true,
        isUnExpectedError: false,
        code: ErrorCodes.AUTH.TOKEN_EXPIRED.code,
      });
    } else if (err instanceof jwt.JsonWebTokenError) {
      throw new AppError({
        message: ErrorCodes.AUTH.INVALID_TOKEN.message,
        statusCode: ErrorCodes.AUTH.INVALID_TOKEN.statusCode,
        isOperational: true,
        isUnExpectedError: false,
        code: ErrorCodes.AUTH.INVALID_TOKEN.code,
      });
    }

    const original = err instanceof Error ? err : new Error(String(err));
    throw new AppError({
      message: ErrorCodes.GENERAL.UNEXPECTED_ERROR.message,
      statusCode: ErrorCodes.GENERAL.UNEXPECTED_ERROR.statusCode,
      isOperational: false,
      originalError: original,
      isUnExpectedError: true,
      operation: 'verifying JWT token',
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
    });
  }
};

export { signAccessToken, verifyAccessToken };
