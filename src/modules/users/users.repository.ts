import prisma from '@/lib/prisma';
import {
  SanitizedUser,
  VerificationEmailInput,
} from '@/modules/auth/auth.types';
import ErrorCodes from '@/shared/constants/error-codes';
import AppError from '@/shared/utils/api-error';
import {
  Prisma,
  Session,
  User,
  VerificationTokenPurpose,
} from '@prisma/client';
import { isBefore } from 'date-fns';
import { clearSession } from '../auth/auth.cache';

const sanitizeUser = (user: User): SanitizedUser => ({
  id: user.id,
  email: user.email,
  name: user.name,
  role: user.role,
  emailVerified: user.emailVerified,
  avatarUrl: user.avatarUrl,
});

const handleUserWriteError = (err: unknown, operation: string): never => {
  if (err instanceof AppError) {
    throw err;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      throw new AppError({
        message: ErrorCodes.USER.USER_ALREADY_EXISTS.message,
        statusCode: ErrorCodes.USER.USER_ALREADY_EXISTS.statusCode,
        isOperational: true,
        code: ErrorCodes.USER.USER_ALREADY_EXISTS.code,
      });
    }
  }

  const original = err instanceof Error ? err : new Error(String(err));
  throw new AppError({
    message: ErrorCodes.GENERAL.UNEXPECTED_ERROR.message,
    statusCode: ErrorCodes.GENERAL.UNEXPECTED_ERROR.statusCode,
    isOperational: false,
    originalError: original,
    isUnExpectedError: true,
    operation,
    code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
  });
};

const findByEmail = async (email: string): Promise<User | null> => {
  try {
    const user: User | null = await prisma.user.findUnique({
      where: { email },
    });

    if (!user) return null;

    return user;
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
      operation: 'Find user by Email in user repository',
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
    });
  }
};

const findByStripeCustomerId = async (
  stripeCustomerId: string
): Promise<User | null> => {
  try {
    const user: User | null = await prisma.user.findUnique({
      where: { stripeCustomerId },
    });

    if (!user) return null;

    return user;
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
      operation: 'findByStripeCustomerId',
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
    });
  }
};

const updateStripeCustomerId = async (
  userId: string,
  stripeCustomerId: string
): Promise<void> => {
  try {
    await prisma.user.update({
      where: { id: userId },
      data: { stripeCustomerId },
    });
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
      operation: 'updateStripeCustomerId',
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
    });
  }
};
type CreateUser = {
  name?: string;
  email: string;
  hashedPassword: string;
};

type CreateUserWithVerificationTokenInput = CreateUser & {
  verificationToken: {
    hashedToken: string;
    purpose: VerificationTokenPurpose;
    expires: Date;
  };
};

const findById = async (
  userID: string
): Promise<Prisma.UserGetPayload<{
  include: { subscription: true };
}> | null> => {
  try {
    const user = await prisma.user.findUnique({
      where: {
        id: userID,
      },
      include: {
        subscription: true,
      },
    });
    if (!user) return null;
    return user;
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
      operation: 'findById',
    });
  }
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

    return sanitizeUser(user);
  } catch (err: unknown) {
    return handleUserWriteError(err, 'Creating the user in user repository');
  }
};

const createUserWithVerificationToken = async (
  data: CreateUserWithVerificationTokenInput
): Promise<SanitizedUser> => {
  try {
    const user = await prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          name: data.name,
          email: data.email,
          hashedPassword: data.hashedPassword,
        },
      });

      await tx.verificationToken.create({
        data: {
          identifier: createdUser.id,
          hashedToken: data.verificationToken.hashedToken,
          purpose: data.verificationToken.purpose,
          expires: data.verificationToken.expires,
        },
      });

      return createdUser;
    });

    return sanitizeUser(user);
  } catch (err: unknown) {
    return handleUserWriteError(
      err,
      'Creating the user and verification token in user repository'
    );
  }
};

/*
    if (sessions.length > 0) {
      await Promise.all(
        sessions.map(async ({ id }) => {
          await clearSession(id);
        })
      );
    }
      */
const updateUserPassword = async (
  userID: string,
  hashedPassword: string,
  sessionId?: string
): Promise<void> => {
  try {
    const allSessions = await prisma.session.findMany({
      where: {
        userId: userID,
      },
    });

    if (!sessionId) {
      await prisma.$transaction([
        prisma.user.update({
          where: {
            id: userID,
          },
          data: {
            hashedPassword,
          },
        }),
        prisma.session.deleteMany({
          where: {
            userId: userID,
          },
        }),
      ]);

      if (allSessions.length > 0) {
        await Promise.all(
          allSessions.map(async ({ id }) => {
            await clearSession(id);
          })
        );
      }
      return;
    } else {
      const allSessionWithoutCurrent = allSessions
        .filter((session) => session.id !== sessionId)
        .map((session: Session) => session.id);

      await prisma.$transaction([
        prisma.user.update({
          where: {
            id: userID,
          },
          data: {
            hashedPassword,
          },
        }),
        prisma.session.deleteMany({
          where: {
            id: {
              in: allSessionWithoutCurrent,
            },
          },
        }),
      ]);
      return;
    }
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
      operation: 'Resetting user Password',
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
    });
  }
};

const createVerificationToken = async (
  data: VerificationEmailInput
): Promise<void> => {
  try {
    if (!data.userID && data.email) {
      const user = await findByEmail(data.email);
      if (!user) {
        throw new AppError({
          message: ErrorCodes.USER.USER_NOT_FOUND.message,
          statusCode: ErrorCodes.USER.USER_NOT_FOUND.statusCode,
          isOperational: true,
          isUnExpectedError: false,
          code: ErrorCodes.USER.USER_NOT_FOUND.code,
        });
      }
      data.userID = user.id;
    }

    const expires =
      data.purpose === 'EMAIL_VERIFICATION'
        ? new Date(Date.now() + 1000 * 60 * 60 * 24)
        : new Date(Date.now() + 1000 * 60 * 60);

    await prisma.user.update({
      where: { id: data.userID },
      data: {
        verificationToken: {
          create: {
            hashedToken: data.token,
            purpose: data.purpose,
            expires,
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
      message: ErrorCodes.GENERAL.UNEXPECTED_ERROR.message,
      statusCode: ErrorCodes.GENERAL.UNEXPECTED_ERROR.statusCode,
      isOperational: false,
      originalError: original,
      isUnExpectedError: true,
      operation: 'save Verification Token',
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
    });
  }
};

const findAndDeleteToken = async (
  hashedToken: string,
  purpose: VerificationTokenPurpose[]
): Promise<{
  userId: string;
  purpose: VerificationTokenPurpose;
  unconfirmedEmail?: string | null;
}> => {
  try {
    const verificationToken = await prisma.verificationToken.findFirst({
      where: {
        purpose: {
          in: purpose,
        },
        hashedToken,
      },
      include: {
        user: true,
      },
    });

    if (!verificationToken) {
      throw new AppError({
        message: ErrorCodes.AUTH.INVALID_VERIFICATION_TOKEN.message,
        statusCode: ErrorCodes.AUTH.INVALID_VERIFICATION_TOKEN.statusCode,
        isOperational: true,
        isUnExpectedError: false,
        code: ErrorCodes.AUTH.INVALID_VERIFICATION_TOKEN.code,
      });
    }

    if (isBefore(verificationToken.expires, new Date())) {
      await prisma.verificationToken.deleteMany({
        where: {
          identifier: verificationToken.identifier,
          purpose: {
            in: purpose,
          },
          hashedToken,
        },
      });
      throw new AppError({
        message: ErrorCodes.AUTH.VERIFICATION_TOKEN_EXPIRED.message,
        statusCode: ErrorCodes.AUTH.VERIFICATION_TOKEN_EXPIRED.statusCode,
        isOperational: true,
        isUnExpectedError: false,
        code: ErrorCodes.AUTH.VERIFICATION_TOKEN_EXPIRED.code,
      });
    }
    await prisma.verificationToken.deleteMany({
      where: { hashedToken, purpose: { in: purpose } },
    });

    return {
      userId: verificationToken.identifier,
      purpose: verificationToken.purpose,
      unconfirmedEmail: verificationToken.user.unconfirmedEmail,
    };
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
      operation: 'verify Verification Token',
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
    });
  }
};

const isUserVerified = async (id: string): Promise<Date | null> => {
  try {
    const user = await prisma.user.findUnique({ where: { id } });

    if (!user) {
      throw new AppError({
        message: ErrorCodes.USER.USER_NOT_FOUND.message,
        statusCode: ErrorCodes.USER.USER_NOT_FOUND.statusCode,
        isOperational: true,
        code: ErrorCodes.USER.USER_NOT_FOUND.code,
      });
    }

    return user.emailVerified;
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
      operation: 'Checking User Is Verified',
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
    });
  }
};

type UpdateUserData = {
  name?: string;
  avatarUrl?: string;
};

const updateUser = async (
  id: string,
  data: UpdateUserData
): Promise<SanitizedUser> => {
  try {
    const updatedUser = await prisma.user.update({
      where: {
        id,
      },
      data,
      select: {
        id: true,
        name: true,
        emailVerified: true,
        role: true,
        email: true,
        avatarUrl: true,
      },
    });

    return updatedUser;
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
      operation: 'Checking User Is Verified',
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
    });
  }
};

const updateEmailPending = async (
  id: string,
  email: string
): Promise<SanitizedUser> => {
  try {
    const updatedUser = await prisma.user.update({
      where: {
        id,
      },
      data: {
        unconfirmedEmail: email,
      },
    });

    return updatedUser;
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
      operation: 'Updating User Email at Pending State',
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
    });
  }
};

const updateEmail = async (
  id: string,
  newEmail: string
): Promise<SanitizedUser> => {
  try {
    const updatedUser = await prisma.user.update({
      where: {
        id,
      },
      data: {
        email: newEmail,
      },
    });

    return updatedUser;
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
      operation: 'Updating User Email',
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
    });
  }
};

const updateVerificationState = async (id: string): Promise<SanitizedUser> => {
  try {
    const updatedUser = await prisma.user.update({
      where: { id },
      data: {
        emailVerified: new Date(),
      },
    });

    return updatedUser;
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
      operation: 'Updating User Email Verification Status',
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
    });
  }
};

const createNewVerificationToken = async (
  userId: string,
  hashedToken: string,
  expires: Date,
  purpose: VerificationTokenPurpose
): Promise<void> => {
  try {
    await prisma.verificationToken.create({
      data: {
        identifier: userId,
        hashedToken,
        expires,
        purpose,
      },
    });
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
      operation: 'Creating New Verification Token',
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
    });
  }
};

const findEmailAlreadyUsed = async (email: string): Promise<boolean> => {
  try {
    const user = await prisma.user.findMany({
      where: {
        email,
      },
    });
    return !!user;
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
      operation: 'finding email Already used or not',
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
    });
  }
};

export {
  createNewVerificationToken,
  createUser,
  createUserWithVerificationToken,
  createVerificationToken,
  findAndDeleteToken,
  findByEmail,
  findById,
  findByStripeCustomerId,
  findEmailAlreadyUsed,
  isUserVerified,
  updateEmail,
  updateEmailPending,
  updateStripeCustomerId,
  updateUser,
  updateUserPassword,
  updateVerificationState,
};
