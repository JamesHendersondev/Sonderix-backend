import { env } from '@/config/env';
import crypto from 'crypto';
import ErrorCodes from '../constants/error-codes';
import AppError from './api-error';

const IV_LENGTH = 16;
const REFRESH_TOKEN_PEPPER = env.REFRESH_TOKEN_PEPPER;
const ALGO = 'sha256' as const;

const getKey = (): Buffer => {
  const rawKey = env.ENCRYPTION_KEY;
  if (!rawKey || rawKey.length !== 64) {
    throw new Error('ENCRYPTION_KEY must be a 64-character hexadecimal string');
  }
  return Buffer.from(rawKey, 'hex');
};

const encrypt = (textToEncrypt: string): string => {
  try {
    const iv = crypto.randomBytes(IV_LENGTH);
    const key = getKey();
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);

    let encrypted = cipher.update(textToEncrypt, 'utf8', 'hex');
    encrypted += cipher.final('hex');

    const authTag = cipher.getAuthTag();

    return [iv.toString('hex'), encrypted, authTag.toString('hex')].join(':');
  } catch (err: unknown) {
    const original = err instanceof Error ? err : new Error(String(err));
    throw new AppError({
      message: ErrorCodes.GENERAL.UNEXPECTED_ERROR.message,
      statusCode: ErrorCodes.GENERAL.UNEXPECTED_ERROR.statusCode,
      isOperational: false,
      originalError: original,
      isUnExpectedError: true,
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
      operation: 'crypto encrypt TFA',
    });
  }
};

const decrypt = (encryptedInput: string): string => {
  try {
    const [ivHex, encryptedContent, authTagHex] = encryptedInput.split(':');

    if (!ivHex || !encryptedContent || !authTagHex) {
      throw new AppError({
        message: ErrorCodes.VALIDATION.INVALID_ENCRYPTED_INPUT.message,
        statusCode: ErrorCodes.VALIDATION.INVALID_ENCRYPTED_INPUT.statusCode,
        isOperational: true,
        code: ErrorCodes.VALIDATION.INVALID_ENCRYPTED_INPUT.code,
      });
    }

    const iv = Buffer.from(ivHex, 'hex');
    const authTag = Buffer.from(authTagHex, 'hex');
    const key = getKey();

    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(encryptedContent, 'hex', 'utf8');
    decrypted += decipher.final('utf8');

    return decrypted;
  } catch (err: unknown) {
    const original = err instanceof Error ? err : new Error(String(err));
    throw new AppError({
      message: ErrorCodes.GENERAL.UNEXPECTED_ERROR.message,
      statusCode: ErrorCodes.GENERAL.UNEXPECTED_ERROR.statusCode,
      isOperational: false,
      originalError: original,
      isUnExpectedError: true,
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
      operation: 'crypto decrypt TFA',
    });
  }
};

const generateRecoveryCodes = (count = 8, length = 16): string[] => {
  const codes: string[] = [];

  for (let i = 0; i < count; i++) {
    const code = crypto
      .randomBytes(length)
      .toString('base64')
      .replace(/[^a-zA-Z0-9]/g, '')
      .slice(0, length);
    codes.push(code);
  }

  return codes;
};

const hmacHash = (data: string): string => {
  const hmac = crypto.createHmac(ALGO, REFRESH_TOKEN_PEPPER);
  hmac.update(data);
  return hmac.digest('hex');
};

const hmacCompare = (plainText: string, expectedHexHash: string): boolean => {
  const actualDigestBuffer = crypto
    .createHmac(ALGO, REFRESH_TOKEN_PEPPER)
    .update(plainText)
    .digest();

  try {
    const expectedDigestBuffer = Buffer.from(expectedHexHash, 'hex');

    if (expectedDigestBuffer.length !== actualDigestBuffer.length) {
      return false;
    }
    return crypto.timingSafeEqual(actualDigestBuffer, expectedDigestBuffer);
  } catch {
    return false;
  }
};

const generateRefreshToken = (): string =>
  crypto
    .randomBytes(32)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

export {
  encrypt,
  decrypt,
  generateRecoveryCodes,
  hmacHash,
  hmacCompare,
  generateRefreshToken,
};
