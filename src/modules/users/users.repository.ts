import type { Session, User, VerificationTokenPurpose } from '@prisma/client';
import { Prisma } from '@prisma/client';
import { isBefore } from 'date-fns';
import { singleton } from 'tsyringe';

import { cacheRepository } from '@/modules/auth/auth.cache';
import type { VerificationEmailInput } from '@/modules/auth/auth.types';
import type { SanitizedUserType } from '@/modules/types/response.type';
import ErrorCodes from '@/shared/constants/error-codes';
import { TOKEN_EXPIRATION } from '@/shared/constants/expiration';
import AppError from '@/shared/utils/api-error';
import type { PrismaTransactionClient } from '@/shared/utils/base-repository';
import { BaseRepository } from '@/shared/utils/base-repository';

type CreateUser = {
  name?: string;
  email: string;
  hashedPassword?: string;
  emailVerified?: Date | null;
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

@singleton()
class UserRepository extends BaseRepository {
  public constructor() {
    super();
  }

  private sanitizeUser(user: User): SanitizedUserType {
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

  async createUser(userData: CreateUser): Promise<SanitizedUserType> {
    return this.execute('Create User', async () => {
      try {
        const user = await this.prisma.user.create({
          data: {
            name: userData.name,
            email: userData.email,
            hashedPassword: userData.hashedPassword,
            emailVerified: userData.emailVerified,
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
    data: CreateUserWithVerificationTokenInput,
    tx?: PrismaTransactionClient
  ): Promise<SanitizedUserType> {
    return this.execute('Create User with Verification Token', async () => {
      const db = tx || this.prisma;
      try {
        if (tx) {
          const user = await db.user.create({
            data: {
              name: data.name,
              email: data.email,
              hashedPassword: data.hashedPassword,
              emailVerified: data.emailVerified,
            },
          });

          await db.verificationToken.create({
            data: {
              identifier: user.id,
              hashedToken: data.verificationToken.hashedToken,
              purpose: data.verificationToken.purpose,
              expires: data.verificationToken.expires,
            },
          });

          return this.sanitizeUser(user);
        } else {
          const user = await this.prisma.$transaction(async (tx) => {
            const createdUser = await tx.user.create({
              data: {
                name: data.name,
                email: data.email,
                hashedPassword: data.hashedPassword,
                emailVerified: data.emailVerified,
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
        }
      } catch (err: unknown) {
        this.handlePrismaUniqueConstraintError(err);
        throw err;
      }
    });
  }

  async updateUserPassword(
    userID: string,
    hashedPassword: string,
    sessionId?: string,
    tx?: PrismaTransactionClient
  ): Promise<void> {
    return this.execute('Update User Password', async () => {
      const db = tx || this.prisma;

      const allSessions = await db.session.findMany({
        where: {
          userId: userID,
        },
      });

      if (!sessionId) {
        if (tx) {
          await db.user.update({
            where: {
              id: userID,
            },
            data: {
              hashedPassword,
            },
          });

          await db.session.deleteMany({
            where: {
              userId: userID,
            },
          });
        } else {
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
        }

        if (allSessions.length > 0) {
          await Promise.all(
            allSessions.map(async ({ id }) => {
              await cacheRepository.clearSessionCache(id);
            })
          );
        }
        return;
      } else {
        const allSessionWithoutCurrent = allSessions
          .filter((session) => session.id !== sessionId)
          .map((session: Session) => session.id);

        if (tx) {
          await db.user.update({
            where: {
              id: userID,
            },
            data: {
              hashedPassword,
            },
          });

          await db.session.deleteMany({
            where: {
              id: {
                in: allSessionWithoutCurrent,
              },
            },
          });
        } else {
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
        }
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

      let expires: Date;
      switch (data.purpose) {
        case 'EMAIL_VERIFICATION':
          expires = new Date(Date.now() + TOKEN_EXPIRATION.EMAIL_VERIFICATION);
          break;
        case 'EMAIL_CHANGE_VERIFICATION':
          expires = new Date(Date.now() + TOKEN_EXPIRATION.EMAIL_CHANGE);
          break;
        case 'ADAPTIVE_OTP':
          expires = new Date(Date.now() + TOKEN_EXPIRATION.ADAPTIVE_OTP);
          break;
        case 'MAGIC_LOGIN':
          expires = new Date(Date.now() + TOKEN_EXPIRATION.MAGIC_LOGIN);
          break;
        case 'PASSWORD_RESET':
        default:
          expires = new Date(Date.now() + TOKEN_EXPIRATION.PASSWORD_RESET);
          break;
      }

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
    purpose: VerificationTokenPurpose[],
    tx?: PrismaTransactionClient
  ): Promise<{
    userId: string;
    purpose: VerificationTokenPurpose;
    unconfirmedEmail?: string | null;
    user: User;
  }> {
    return this.execute('Find and Delete Verification Token', async () => {
      const db = tx || this.prisma;
      const verificationToken = await db.verificationToken.findFirst({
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
        await db.verificationToken.deleteMany({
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
      await db.verificationToken.deleteMany({
        where: { hashedToken, purpose: { in: purpose } },
      });

      return {
        userId: verificationToken.identifier,
        purpose: verificationToken.purpose,
        unconfirmedEmail: verificationToken.user.unconfirmedEmail,
        user: verificationToken.user,
      };
    });
  }

  async updateUser(
    id: string,
    data: UpdateUserData
  ): Promise<SanitizedUserType> {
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

  async updateEmailPending(
    id: string,
    email: string
  ): Promise<SanitizedUserType> {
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

  async updateEmail(
    id: string,
    newEmail: string,
    tx?: PrismaTransactionClient
  ): Promise<SanitizedUserType> {
    return this.execute('Update User Email', async () => {
      const db = tx || this.prisma;

      return await db.user.update({
        where: {
          id,
        },
        data: {
          email: newEmail,
        },
      });
    });
  }

  async updateVerificationState(
    id: string,
    tx?: PrismaTransactionClient
  ): Promise<SanitizedUserType> {
    return this.execute('Update Email Verification Status', async () => {
      const db = tx || this.prisma;
      return await db.user.update({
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

  async updatePasswordResetAccessToken(
    userId: string,
    accessToken: string
  ): Promise<void> {
    return this.execute(
      'Updating user Password Reset Access Token',
      async () => {
        await this.prisma.user.update({
          where: { id: userId },
          data: { passwordResetAccessToken: accessToken },
        });
      }
    );
  }

  async findAndDeletePasswordResetAccessToken(
    accessToken: string,
    tx?: PrismaTransactionClient
  ): Promise<User> {
    return this.execute(
      'find and delete password Reset Access Token',
      async () => {
        const db = tx || this.prisma;
        const token = await db.user.findFirstOrThrow({
          where: { passwordResetAccessToken: accessToken },
        });

        if (token) {
          await db.user.update({
            where: {
              id: token.id,
            },
            data: {
              passwordResetAccessToken: null,
            },
          });
          return token;
        }
        throw new AppError({
          message: ErrorCodes.AUTH.INVALID_VERIFICATION_TOKEN.message,
          statusCode: ErrorCodes.AUTH.INVALID_VERIFICATION_TOKEN.statusCode,
          isOperational: true,
          isUnExpectedError: false,
          code: ErrorCodes.AUTH.INVALID_VERIFICATION_TOKEN.code,
        });
      }
    );
  }
}

export { UserRepository };
