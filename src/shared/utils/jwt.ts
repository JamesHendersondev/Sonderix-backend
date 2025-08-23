import jwt from 'jsonwebtoken';
import AppError from './api-error';
import { Role } from '@prisma/client';
import { env } from '@/config/env';

const secret = env.JWT_SECRET!;
const expiresIn = env.JWT_ACCESS_TOKEN_EXPIRES_IN!;

type payload = {
  id: string;
  role: Role;
};

const generateToken = (data: payload): string => {
  return jwt.sign({ user: data.id, role: data.role }, secret, {
    expiresIn: expiresIn as jwt.SignOptions['expiresIn'],
  });
};

const verifyToken = (token: string): payload => {
  try {
    return jwt.verify(token, secret) as payload;
  } catch (err: unknown) {
    if (err instanceof AppError) {
      throw err;
    } else if (err instanceof jwt.TokenExpiredError) {
      throw new AppError({
        message: 'Token Expired',
        statusCode: 401,
        isOperational: true,
        isUnExpectedError: false,
        code: 'TOKEN_EXPIRED',
      });
    } else if (err instanceof jwt.JsonWebTokenError) {
      throw new AppError({
        message: 'Invalid Token',
        statusCode: 401,
        isOperational: true,
        isUnExpectedError: false,
        code: 'INVALID_TOKEN',
      });
    }

    const original = err instanceof Error ? err : new Error(String(err));
    throw new AppError({
      message: 'An unexpected error occurred while Verifying the token.',
      statusCode: 500,
      isOperational: false,
      originalError: original,
      isUnExpectedError: true,
      code: 'UNEXPECTED_ERROR',
    });
  }
};

const decodeToken = (token: string): payload => {
  try {
    return jwt.verify(token, secret, { ignoreExpiration: true }) as payload;
  } catch (err: unknown) {
    const original = err instanceof Error ? err : new Error(String(err));
    throw new AppError({
      message: 'An unexpected error occurred while Decoding the token.',
      statusCode: 500,
      isOperational: false,
      originalError: original,
      isUnExpectedError: true,
      code: 'UNEXPECTED_ERROR',
    });
  }
};

export { generateToken, verifyToken, decodeToken };
