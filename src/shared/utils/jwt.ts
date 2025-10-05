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

interface AccessTokenPayload {
  iss: string; // issuer
  aud: string; // audience
  sid: string; // session id
  role: Role; // role of the user
  jti: string; // unique token id
  iat: number; // issued at (epoch seconds)
  nbf: number; // not before (epoch seconds)
  exp: number; // expiration (epoch seconds)
}

const signAccessToken = (
  sessionId: string,
  role: Role,
  time?: jwt.SignOptions['expiresIn']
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
  };

  const privetKey = getPrivateAndPublicKey().privateKey;

  return jwt.sign(payload, privetKey, {
    algorithm: env.JWT_ALG,
    keyid: env.JWT_KID,
    expiresIn: time ? time : env.ACCESS_TOKEN_TTL,
  });
};

const verifyAccessToken = (token: string) => {
  const publicKey = getPrivateAndPublicKey().publicKey;
  return jwt.verify(token, publicKey, {
    algorithms: [env.JWT_ALG],
    issuer: env.AUTH_ISSUER,
    audience: env.AUTH_AUDIENCE,
  }) as AccessTokenPayload;
};

export { signAccessToken, verifyAccessToken };
