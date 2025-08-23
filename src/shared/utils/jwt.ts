import jwt from 'jsonwebtoken';
import AppError from './api-error';
import { Role } from '@prisma/client';
import { env } from '@/config/env';
import ErrorCodes from '../constants/error-codes';
import { DecodedUserPayload } from '@/@types/express';

const secret = env.JWT_SECRET!;
const expiresIn = env.JWT_ACCESS_TOKEN_EXPIRES_IN!;

const generateToken = (data: DecodedUserPayload): string => {
  return jwt.sign({ user: data.userId, role: data.role }, secret, {
    expiresIn: expiresIn as jwt.SignOptions['expiresIn'],
  });
};

const verifyToken = (token: string): DecodedUserPayload => {
  try {
    return jwt.verify(token, secret) as DecodedUserPayload;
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

const decodeToken = (token: string): DecodedUserPayload => {
  try {
    return jwt.verify(token, secret, {
      ignoreExpiration: true,
    }) as DecodedUserPayload;
  } catch (err: unknown) {
    if (err instanceof AppError) {
      throw err;
    }
    const original = err instanceof Error ? err : new Error(String(err));
    throw new AppError({
      message: ErrorCodes.GENERAL.UNEXPECTED_ERROR.message,
      statusCode: ErrorCodes.GENERAL.UNEXPECTED_ERROR.statusCode,
      isOperational: false,
      originalError: original,
      isUnExpectedError: true,
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
      operation: 'Decoding JWT Token',
    });
  }
};

export { generateToken, verifyToken, decodeToken };
