import type { Role, Session, User } from '@prisma/client';
import { subMinutes } from 'date-fns';

import prisma from '@/lib/prisma';

// ============================================================================
// Database Utilities
// ============================================================================

const updateUser = async (role: Role, email: string): Promise<User> => {
  return await prisma.user.update({
    where: { email },
    data: {
      emailVerified: new Date(),
      role,
    },
  });
};

const findUserSession = async (email: string): Promise<Session> => {
  const session = await prisma.session.findFirst({
    where: { user: { email } },
    orderBy: { createdAt: 'desc' },
  });

  if (!session) {
    throw new Error(`Session not found for user: ${email}`);
  }

  return session;
};

const expireEmailVerificationTokens = async (email: string): Promise<User> =>
  prisma.user.update({
    where: { email },
    data: {
      verificationToken: {
        updateMany: {
          where: { purpose: 'EMAIL_VERIFICATION' },
          data: { expires: subMinutes(new Date(), 5) },
        },
      },
    },
  });

const upsertUserAuthenticator = async (
  email: string,
  hashedEmailCode: string,
  encryptedTotpSecret: string
): Promise<User> =>
  prisma.user.update({
    where: { email },
    data: {
      authenticator: {
        upsert: {
          create: {
            active: true,
            hashedEmailCode,
            encryptedTotpSecret,
          },
          update: {
            active: true,
            hashedEmailCode,
            encryptedTotpSecret,
          },
        },
      },
    },
  });

export {
  expireEmailVerificationTokens,
  findUserSession,
  updateUser,
  upsertUserAuthenticator,
};
