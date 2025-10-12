import prisma from '@/lib/prisma';
import AppError from '@/shared/utils/api-error';
import {
  Prisma,
  Session,
  User,
  VerificationTokenPurpose,
} from '@prisma/client';
import { SanitizedUser, VerificationEmailInput } from './auth.types';
import { isBefore, min } from 'date-fns';
import ErrorCodes from '@/shared/constants/error-codes';
import { env } from '@/config/env';
import { clearSession } from './auth.cache';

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
      operation: 'Find user by Email in Auth Repository',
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

const createUser = async (userData: CreateUser): Promise<SanitizedUser> => {
  try {
    const user: User = await prisma.user.create({
      data: {
        name: userData.name,
        email: userData.email,
        hashedPassword: userData.hashedPassword,
      },
    });
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      emailVerified: user.emailVerified,
      avatarUrl: user.avatarUrl,
    };
  } catch (err: unknown) {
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
      operation: 'Creating the user in Auth Repository',
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
    });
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

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      emailVerified: user.emailVerified,
      avatarUrl: user.avatarUrl,
    };
  } catch (err: unknown) {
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
      operation: 'Creating the user and verification token in Auth Repository',
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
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
          message: ErrorCodes.USER.USER_NOT_FOUND.message,
          statusCode: ErrorCodes.USER.USER_NOT_FOUND.statusCode,
          isOperational: true,
          isUnExpectedError: false,
          code: ErrorCodes.USER.USER_NOT_FOUND.code,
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
      message: ErrorCodes.GENERAL.UNEXPECTED_ERROR.message,
      statusCode: ErrorCodes.GENERAL.UNEXPECTED_ERROR.statusCode,
      isOperational: false,
      originalError: original,
      isUnExpectedError: true,
      operation: 'Save Verification Token in Auth Repository',
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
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
        message: ErrorCodes.AUTH.INVALID_VERIFICATION_TOKEN.message,
        statusCode: ErrorCodes.AUTH.INVALID_VERIFICATION_TOKEN.statusCode,
        isOperational: true,
        isUnExpectedError: false,
        code: ErrorCodes.AUTH.INVALID_VERIFICATION_TOKEN.code,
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
        message: ErrorCodes.AUTH.TOKEN_EXPIRED.message,
        statusCode: ErrorCodes.AUTH.TOKEN_EXPIRED.statusCode,
        isOperational: true,
        isUnExpectedError: false,
        code: ErrorCodes.AUTH.TOKEN_EXPIRED.code,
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
      message: ErrorCodes.GENERAL.UNEXPECTED_ERROR.message,
      statusCode: ErrorCodes.GENERAL.UNEXPECTED_ERROR.statusCode,
      isOperational: false,
      originalError: original,
      isUnExpectedError: true,
      operation: 'Verify Verification Token in Auth Repository',
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
    });
  }
};

const createSession = async (
  userId: string,
  hashedToken: string
): Promise<Session> => {
  try {
    const now = Date.now();
    const res: Session = await prisma.session.create({
      data: {
        userId,
        token_hash: hashedToken,
        expires: min([
          new Date(now + Number(env.REFRESH_TOKEN_ABSOLUTE_TTL) * 1000),
          new Date(now + Number(env.REFRESH_TOKEN_IDLE_TTL) * 1000),
        ]),
      },
    });
    return res;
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
      operation: 'Verify Verification Token in Auth Repository',
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
    });
  }
};

const findSessionByToken = async (
  refreshToken: string
): Promise<Prisma.SessionGetPayload<{ include: { user: true } }> | null> => {
  try {
    const res: Prisma.SessionGetPayload<{ include: { user: true } }> | null =
      await prisma.session.findFirst({
        where: {
          OR: [{ token_hash: refreshToken }, { prev_token_hash: refreshToken }],
        },
        include: {
          user: true,
        },
      });

    return res;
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
      operation: 'Verify Verification Token in Auth Repository',
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
    });
  }
};

const findSessionBySessionId = async (
  id: string
): Promise<Prisma.SessionGetPayload<{ include: { user: true } }> | null> => {
  try {
    const res: Prisma.SessionGetPayload<{ include: { user: true } }> | null =
      await prisma.session.findFirst({
        where: {
          id,
        },
        include: {
          user: true,
        },
      });

    return res;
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
      operation: 'Verify Verification Token in Auth Repository',
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
    });
  }
};

const findSessionByUserId = async (
  userId: string
): Promise<Prisma.SessionGetPayload<{ include: { user: true } }> | null> => {
  try {
    const res: Prisma.SessionGetPayload<{ include: { user: true } }> | null =
      await prisma.session.findFirst({
        where: {
          userId,
        },
        include: {
          user: true,
        },
      });

    return res;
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
      operation: 'Verify Verification Token in Auth Repository',
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
    });
  }
};

const deleteSession = async (sessionId: string): Promise<void> => {
  try {
    await prisma.session.delete({
      where: {
        id: sessionId,
      },
    });
    await clearSession(sessionId);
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
      operation: 'Verify Verification Token in Auth Repository',
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
    });
  }
};

const deleteAllUserSession = async (userId: string): Promise<void> => {
  try {
    const sessions = await prisma.session.findMany({
      where: {
        userId,
      },
      select: {
        id: true,
      },
    });

    await prisma.session.deleteMany({
      where: {
        userId,
      },
    });

    if (sessions.length > 0) {
      await Promise.all(
        sessions.map(async ({ id }) => {
          await clearSession(id);
        })
      );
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
      operation: 'Verify Verification Token in Auth Repository',
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
    });
  }
};

type UpdateSession = {
  sessionId: string;
  token_hash: string;
  prev_token_hash: string;
  prev_token_consumed?: boolean;
  prev_token_grace_until?: Date;
  rotation_counter: number;
};

const updateSession = async (
  data: UpdateSession
): Promise<Prisma.SessionGetPayload<{ include: { user: true } }> | null> => {
  try {
    const res: Prisma.SessionGetPayload<{ include: { user: true } }> | null =
      await prisma.session.update({
        where: {
          id: data.sessionId,
        },
        data: {
          token_hash: data.token_hash,
          prev_token_hash: data.prev_token_hash,
          prev_token_consumed: data.prev_token_consumed
            ? data.prev_token_consumed
            : false,
          prev_token_grace_until: data.prev_token_grace_until
            ? data.prev_token_grace_until
            : null,
          rotation_counter: data.rotation_counter,
        },
        include: {
          user: true,
        },
      });

    return res;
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
      operation: 'Verify Verification Token in Auth Repository',
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
    });
  }
};

export {
  findByEmail,
  createUser,
  createUserWithVerificationToken,
  saveVerificationToken,
  verifyVerificationToken,
  createSession,
  findSessionByToken,
  deleteSession,
  updateSession,
  findSessionByUserId,
  deleteAllUserSession,
  findSessionBySessionId,
};
