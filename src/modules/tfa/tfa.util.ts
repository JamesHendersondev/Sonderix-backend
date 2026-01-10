import { authenticator } from 'otplib';

import ErrorCodes from '@/shared/constants/error-codes';
import AppError from '@/shared/utils/api-error';

authenticator.options = { window: 1 };

const generateTotpSecret = () => {
  try {
    return authenticator.generateSecret();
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
      operation: 'Generate TOTP Secret',
    });
  }
};
const generateOtpAuthUrl = (email: string, secret: string): string => {
  try {
    return authenticator.keyuri(email, 'Sonderix', secret);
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
      operation: 'Generate OTP auth URL',
    });
  }
};
const verifyTotpToken = (token: string, secret: string): boolean => {
  try {
    return authenticator.check(token, secret);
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
      operation: 'Verify TOTP Token',
    });
  }
};

export { generateOtpAuthUrl, generateTotpSecret, verifyTotpToken };
