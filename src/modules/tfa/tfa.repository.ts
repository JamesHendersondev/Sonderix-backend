import prisma from '@/lib/prisma';
import { authRecord, CreateTotpAuth, EmailOrID } from '@/modules/tfa/tfa.types';
import ErrorCodes from '@/shared/constants/error-codes';
import AppError from '@/shared/utils/api-error';
import { Authenticator } from '@prisma/client';

const isTwoFactorEnabled = async (data: EmailOrID): Promise<boolean> => {
  try {
    const userID =
      data.userID ??
      (
        await prisma.user.findUnique({
          where: { email: data.email },
          select: { id: true },
        })
      )?.id;

    if (!userID) {
      throw new AppError({
        message: ErrorCodes.USER.USER_NOT_FOUND.message,
        statusCode: ErrorCodes.USER.USER_NOT_FOUND.statusCode,
        isOperational: true,
        isUnExpectedError: false,
        code: ErrorCodes.USER.USER_NOT_FOUND.code,
      });
    }

    const authenticator = await prisma.authenticator.findUnique({
      where: { userId: userID },
    });

    return Boolean(authenticator);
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
      operation: 'Check the User is Two Factor Enabled',
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
    });
  }
};

const createTotpAuthenticator = async (
  data: CreateTotpAuth
): Promise<authRecord> => {
  try {
    const authRecord = await prisma.authenticator.upsert({
      where: {
        userId: data.userID,
      },
      update: {
        encryptedTotpSecret: data.encryptedTotpSecret,
        hashedRecoveryCodes: data.hashedRecoveryCodes,
        active: false,
      },
      create: {
        userId: data.userID,
        encryptedTotpSecret: data.encryptedTotpSecret,
        hashedRecoveryCodes: data.hashedRecoveryCodes,
        active: false,
      },
    });
    return authRecord;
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
      operation: 'Create TOTP Authenticator Record On Database',
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
    });
  }
};

const findAuthenticatorByUserId = async (
  userID: string
): Promise<authRecord | null> => {
  try {
    const authRecord: authRecord | null = await prisma.authenticator.findUnique(
      {
        where: { userId: userID },
      }
    );

    return authRecord;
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
      operation: 'find Authenticator By UserId',
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
    });
  }
};

const activateAuthenticator = async (
  userID: string
): Promise<authRecord | null> => {
  try {
    const authRecord: authRecord | null = await prisma.authenticator.update({
      where: { userId: userID },
      data: {
        active: true,
      },
    });

    return authRecord;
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
      operation: 'activate Authenticator',
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
    });
  }
};

export {
  createTotpAuthenticator,
  isTwoFactorEnabled,
  findAuthenticatorByUserId,
  activateAuthenticator,
};
