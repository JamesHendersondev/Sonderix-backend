import prisma from '@/lib/prisma';
import AppError from '@/shared/utils/api-error';
import { Prisma, User } from '@prisma/client';
import { SanitizedUser, VerificationEmailInput } from './auth.types';
import { isBefore } from 'date-fns';

const findByEmail = async (email: string): Promise<SanitizedUser | null> => {
  try {
    const user: User | null = await prisma.user.findUnique({
      where: { email },
    });

    if (!user) return null;

    const { hashedPassword, ...userWithoutPassword } = user;
    return userWithoutPassword as SanitizedUser;
  } catch (err: unknown) {
    if (err instanceof AppError) {
      throw err;
    }
    const original = err instanceof Error ? err : new Error(String(err));
    throw new AppError({
      message: 'An unexpected error occurred while retrieving the user.',
      statusCode: 500,
      isOperational: false,
      originalError: original,
      isUnExpectedError: true,
      code: 'UNEXPECTED_ERROR',
    });
  }
};

type CreateUser = {
  name?: string;
  email: string;
  hashedPassword: string;
};

const createUser = async (userData: CreateUser): Promise<SanitizedUser> => {
  try {
    const user: User = await prisma.user.create({
      data: {
        name: userData.name,
        email: userData.email,
        hashedPassword: userData.hashedPassword,
      },
    });
    const { hashedPassword, ...userWithoutPassword } = user;
    return userWithoutPassword as SanitizedUser;
  } catch (err: unknown) {
    if (err instanceof AppError) {
      throw err;
    }
    if (err instanceof Prisma.PrismaClientKnownRequestError) {
      if (err.code === 'P2002') {
        throw new AppError({
          message: 'User Already Exists. Please Use Different Email Address.',
          statusCode: 409,
          isOperational: true,
          isUnExpectedError: false,
          code: 'USER_EXISTS',
        });
      }
    }
    const original = err instanceof Error ? err : new Error(String(err));
    throw new AppError({
      message: 'An unexpected error occurred while Creating the user.',
      statusCode: 500,
      isOperational: false,
      originalError: original,
      isUnExpectedError: true,
      code: 'UNEXPECTED_ERROR',
    });
  }
};

const saveVerificationToken = async (
  data: VerificationEmailInput
): Promise<void> => {
  try {
    if (!data.userID && data.email) {
      const user = await findByEmail(data.email);
      if (!user) {
        throw new AppError({
          message:
            'User Does Not Exists. Please Double Check Your Email Address.',
          statusCode: 404,
          isOperational: true,
          isUnExpectedError: false,
          code: 'USER_DOES_NOT_EXISTS',
        });
      }
      data.userID = user.id;
    }

    await prisma.user.update({
      where: { id: data.userID },
      data: {
        verificationToken: {
          create: {
            hashedToken: data.token,
            purpose: 'EMAIL_VERIFICATION',
            expires: new Date(Date.now() + 1000 * 60 * 60 * 24),
          },
        },
      },
    });
  } catch (err: unknown) {
    if (err instanceof AppError) {
      throw err;
    }
    const original = err instanceof Error ? err : new Error(String(err));
    throw new AppError({
      message:
        'An unexpected error occurred while Saving the Verification Token',
      statusCode: 500,
      isOperational: false,
      originalError: original,
      isUnExpectedError: true,
      code: 'UNEXPECTED_ERROR',
    });
  }
};

const verifyVerificationToken = async (hashedToken: string): Promise<void> => {
  try {
    const userID = await prisma.verificationToken.findFirst({
      where: {
        purpose: 'EMAIL_VERIFICATION',
        hashedToken,
      },
      select: {
        identifier: true,
        expires: true,
        createdAt: true,
      },
    });

    if (!userID) {
      throw new AppError({
        message: 'Invalid verification token',
        statusCode: 401,
        isOperational: true,
        isUnExpectedError: false,
        code: 'AUTH_INVALID_TOKEN',
      });
    }

    if (isBefore(userID.expires, new Date())) {
      await prisma.verificationToken.deleteMany({
        where: {
          identifier: userID.identifier,
          purpose: 'EMAIL_VERIFICATION',
          hashedToken,
        },
      });
      throw new AppError({
        message: 'Verification token has expired',
        statusCode: 401,
        isOperational: true,
        isUnExpectedError: false,
        code: 'AUTH_TOKEN_EXPIRED',
      });
    }

    await prisma.$transaction([
      prisma.user.update({
        where: { id: userID.identifier },
        data: {
          emailVerified: new Date(),
        },
      }),
      prisma.verificationToken.deleteMany({
        where: {
          identifier: userID.identifier,
          purpose: 'EMAIL_VERIFICATION',
          hashedToken,
        },
      }),
    ]);
  } catch (err: unknown) {
    if (err instanceof AppError) {
      throw err;
    }
    const original = err instanceof Error ? err : new Error(String(err));
    throw new AppError({
      message:
        'An unexpected error occurred while Verifying Email Verification',
      statusCode: 500,
      isOperational: false,
      originalError: original,
      isUnExpectedError: true,
      code: 'UNEXPECTED_ERROR',
    });
  }
};

export {
  findByEmail,
  createUser,
  saveVerificationToken,
  verifyVerificationToken,
};
