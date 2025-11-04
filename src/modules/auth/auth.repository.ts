import { env } from '@/config/env';
import prisma from '@/lib/prisma';
import ErrorCodes from '@/shared/constants/error-codes';
import AppError from '@/shared/utils/api-error';
import { Prisma, Session } from '@prisma/client';
import { isBefore, min } from 'date-fns';
import { clearSessionCache } from '@/modules/auth/auth.cache';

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
    await clearSessionCache(sessionId);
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
          await clearSessionCache(id);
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
const deleteAllUserSessionsExceptCurrent = async (
  userId: string,
  currentSessionId: string
): Promise<void> => {
  try {
    const allSessions = await prisma.session.findMany({
      where: {
        userId,
      },
    });

    const sessionIdsToDelete = Array.from(
      new Set(
        allSessions
          .filter((session) => session.id !== currentSessionId)
          .map((session) => session.id)
      )
    );

    await prisma.session.deleteMany({
      where: {
        id: {
          in: sessionIdsToDelete,
        },
      },
    });

    const clearPromises = sessionIdsToDelete.map((sessionId) =>
      clearSessionCache(sessionId).catch((err: Error) => {
        console.error(`Failed to clear session ${sessionId}:`, err);
      })
    );

    await Promise.all(clearPromises);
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
      operation: 'finding all sessions.',
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
    });
  }
};

const findSessionsByUserId = async (
  userId: string
): Promise<Session[] | null> => {
  try {
    return await prisma.session.findMany({
      where: {
        userId,
      },
      orderBy: {
        last_used_at: 'desc',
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
      operation: 'finding all sessions.',
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
    });
  }
};

const deleteSessionByIdAndUserId = async (
  sessionId: string,
  userId: string
): Promise<void> => {
  try {
    await prisma.session.deleteMany({
      where: {
        userId,
        id: sessionId,
      },
    });
    await clearSessionCache(sessionId);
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
      operation: 'finding all sessions.',
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
    });
  }
};

export {
  createSession,
  deleteAllUserSession,
  deleteAllUserSessionsExceptCurrent,
  deleteSession,
  deleteSessionByIdAndUserId,
  findSessionBySessionId,
  findSessionByToken,
  findSessionByUserId,
  findSessionsByUserId,
  updateSession,
  verifyVerificationToken,
};
