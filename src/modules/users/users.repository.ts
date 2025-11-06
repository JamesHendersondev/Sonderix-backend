import prisma from '@/lib/prisma';
import {
  SanitizedUser,
  VerificationEmailInput,
} from '@/modules/auth/auth.types';
import ErrorCodes from '@/shared/constants/error-codes';
import AppError from '@/shared/utils/api-error';
import { BaseRepository } from '@/shared/utils/base-repository';
import {
  Prisma,
  Session,
  User,
  VerificationTokenPurpose,
} from '@prisma/client';
import { isBefore } from 'date-fns';
import { clearSessionCache } from '@/modules/auth/auth.cache';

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

type UpdateUserData = {
  name?: string;
  avatarUrl?: string;
};

export type FindFullUserType =
  | { userId: string; email?: string }
  | { userId?: string; email: string };

class UserRepository extends BaseRepository {
  public constructor() {
    super(prisma);
  }

  private sanitizeUser(user: User): SanitizedUser {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      emailVerified: user.emailVerified,
      avatarUrl: user.avatarUrl,
    };
  }

  private handlePrismaUniqueConstraintError(err: unknown): void {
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
  }

  async findByStripeCustomerId(stripeCustomerId: string): Promise<User | null> {
    return this.execute('Find User by Stripe Customer ID', async () => {
      const user = await this.prisma.user.findUnique({
        where: { stripeCustomerId },
      });

      if (!user) return null;

      return user;
    });
  }

  async updateStripeCustomerId(
    userId: string,
    stripeCustomerId: string
  ): Promise<void> {
    return this.execute('Update Stripe Customer ID', async () => {
      await this.prisma.user.update({
        where: { id: userId },
        data: { stripeCustomerId },
      });
    });
  }

  async findFullUser(data: FindFullUserType): Promise<Prisma.UserGetPayload<{
    include: {
      subscription: true;
      authenticator: true;
      sessions: true;
      verificationToken: true;
    };
  }> | null> {
    return this.execute('Find User Full Data by ID', async () => {
      const { email, userId } = data;
      if (email) {
        return await this.prisma.user.findUnique({
          where: {
            email,
          },
          include: {
            subscription: true,
            authenticator: true,
            sessions: true,
            verificationToken: true,
          },
        });
      } else {
        return await this.prisma.user.findUnique({
          where: {
            id: userId,
          },
          include: {
            subscription: true,
            authenticator: true,
            sessions: true,
            verificationToken: true,
          },
        });
      }
    });
  }

  async createUser(userData: CreateUser): Promise<SanitizedUser> {
    return this.execute('Create User', async () => {
      try {
        const user = await this.prisma.user.create({
          data: {
            name: userData.name,
            email: userData.email,
            hashedPassword: userData.hashedPassword,
          },
        });

        return this.sanitizeUser(user);
      } catch (err: unknown) {
        this.handlePrismaUniqueConstraintError(err);
        throw err;
      }
    });
  }

  async createUserWithVerificationToken(
    data: CreateUserWithVerificationTokenInput
  ): Promise<SanitizedUser> {
    return this.execute('Create User with Verification Token', async () => {
      try {
        const user = await this.prisma.$transaction(async (tx) => {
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

        return this.sanitizeUser(user);
      } catch (err: unknown) {
        this.handlePrismaUniqueConstraintError(err);
        throw err;
      }
    });
  }

  async updateUserPassword(
    userID: string,
    hashedPassword: string,
    sessionId?: string
  ): Promise<void> {
    return this.execute('Update User Password', async () => {
      const allSessions = await this.prisma.session.findMany({
        where: {
          userId: userID,
        },
      });

      if (!sessionId) {
        await this.prisma.$transaction([
          this.prisma.user.update({
            where: {
              id: userID,
            },
            data: {
              hashedPassword,
            },
          }),
          this.prisma.session.deleteMany({
            where: {
              userId: userID,
            },
          }),
        ]);

        if (allSessions.length > 0) {
          await Promise.all(
            allSessions.map(async ({ id }) => {
              await clearSessionCache(id);
            })
          );
        }
        return;
      } else {
        const allSessionWithoutCurrent = allSessions
          .filter((session) => session.id !== sessionId)
          .map((session: Session) => session.id);

        await this.prisma.$transaction([
          this.prisma.user.update({
            where: {
              id: userID,
            },
            data: {
              hashedPassword,
            },
          }),
          this.prisma.session.deleteMany({
            where: {
              id: {
                in: allSessionWithoutCurrent,
              },
            },
          }),
        ]);
        return;
      }
    });
  }

  async createVerificationToken(data: VerificationEmailInput): Promise<void> {
    return this.execute('Create Verification Token', async () => {
      if (!data.userID && data.email) {
        const user = await this.findFullUser({ email: data.email });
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

      await this.prisma.user.update({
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
    });
  }

  async findAndDeleteToken(
    hashedToken: string,
    purpose: VerificationTokenPurpose[]
  ): Promise<{
    userId: string;
    purpose: VerificationTokenPurpose;
    unconfirmedEmail?: string | null;
  }> {
    return this.execute('Find and Delete Verification Token', async () => {
      const verificationToken = await this.prisma.verificationToken.findFirst({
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
        await this.prisma.verificationToken.deleteMany({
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
      await this.prisma.verificationToken.deleteMany({
        where: { hashedToken, purpose: { in: purpose } },
      });

      return {
        userId: verificationToken.identifier,
        purpose: verificationToken.purpose,
        unconfirmedEmail: verificationToken.user.unconfirmedEmail,
      };
    });
  }

  async isUserVerified(id: string): Promise<Date | null> {
    return this.execute('Check if User is Verified', async () => {
      const user = await this.prisma.user.findUnique({ where: { id } });

      if (!user) {
        throw new AppError({
          message: ErrorCodes.USER.USER_NOT_FOUND.message,
          statusCode: ErrorCodes.USER.USER_NOT_FOUND.statusCode,
          isOperational: true,
          code: ErrorCodes.USER.USER_NOT_FOUND.code,
        });
      }

      return user.emailVerified;
    });
  }

  async updateUser(id: string, data: UpdateUserData): Promise<SanitizedUser> {
    return this.execute('Update User', async () => {
      return await this.prisma.user.update({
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
    });
  }

  async updateEmailPending(id: string, email: string): Promise<SanitizedUser> {
    return this.execute('Update Email Pending', async () => {
      return await this.prisma.user.update({
        where: {
          id,
        },
        data: {
          unconfirmedEmail: email,
        },
      });
    });
  }

  async updateEmail(id: string, newEmail: string): Promise<SanitizedUser> {
    return this.execute('Update User Email', async () => {
      return await this.prisma.user.update({
        where: {
          id,
        },
        data: {
          email: newEmail,
        },
      });
    });
  }

  async updateVerificationState(id: string): Promise<SanitizedUser> {
    return this.execute('Update Email Verification Status', async () => {
      return await this.prisma.user.update({
        where: { id },
        data: {
          emailVerified: new Date(),
        },
      });
    });
  }

  async createNewVerificationToken(
    userId: string,
    hashedToken: string,
    expires: Date,
    purpose: VerificationTokenPurpose
  ): Promise<void> {
    return this.execute('Create New Verification Token', async () => {
      await this.prisma.verificationToken.create({
        data: {
          identifier: userId,
          hashedToken,
          expires,
          purpose,
        },
      });
    });
  }

  async findEmailAlreadyUsed(email: string): Promise<User | null> {
    return this.execute('Find Email Already Used', async () => {
      return await this.prisma.user.findUnique({
        where: {
          email,
        },
      });
    });
  }
}

export const userRepository = new UserRepository();
