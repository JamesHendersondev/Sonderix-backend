import jwt from 'jsonwebtoken';
import AppError from '@/shared/utils/api-error';
import { env } from '@/config/env';
import ErrorCodes from '../constants/error-codes';
import { DecodedUserPayload } from '@/@types/express';
import { Role } from '@prisma/client';
import { randomUUID } from 'crypto';

const getPrivateAndPublicKey = () => {
  const privateKey = Buffer.from(
    env.JWT_PRIVATE_KEY_PEM_BASE64,
    'base64'
  ).toString('utf8');
  const publicKey = Buffer.from(
    env.JWT_PUBLIC_KEY_PEM_BASE64,
    'base64'
  ).toString('utf8');

  return { privateKey, publicKey };
};

type TokenType = 'normal' | 'temporary';

interface AccessTokenPayload {
  iss: string; // issuer
  aud: string; // audience
  sid: string; // session id
  role: Role; // role of the user
  jti: string; // unique token id
  iat: number; // issued at (epoch seconds)
  nbf: number; // not before (epoch seconds)
  exp: number; // expiration (epoch seconds)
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
    exp: Math.floor(Date.now() / 1000) + env.ACCESS_TOKEN_TTL,
    token_type: type,
  };

  const expiresIn = type === 'temporary' ? 180 : env.ACCESS_TOKEN_TTL;

  const privetKey = getPrivateAndPublicKey().privateKey;

  return jwt.sign(payload, privetKey, {
    algorithm: env.JWT_ALG,
    keyid: env.JWT_KID,
    expiresIn,
  });
};

const verifyAccessToken = (token: string) => {
  try {
    const publicKey = getPrivateAndPublicKey().publicKey;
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
      operation: 'verifying JWT token ',
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
    });
  }
};

export { signAccessToken, verifyAccessToken };
