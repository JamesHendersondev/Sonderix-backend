import type { User, VerificationTokenPurpose } from '@prisma/client';
import { Prisma } from '@prisma/client';
import { isBefore } from 'date-fns';
import { inject, singleton } from 'tsyringe';

import type { VerificationEmailInput } from '@/modules/auth/auth.types';
import { CacheInvalidationRepository } from '@/modules/cache/cache-invalidation.repository';
import type { SanitizedUserType } from '@/modules/types/response.type';
import ErrorCodes from '@/shared/constants/error-codes';
import { TOKEN_EXPIRATION } from '@/shared/constants/expiration';
import { CacheService } from '@/shared/services/cache.service';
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
  public constructor(
    @inject(CacheService) private readonly cacheService: CacheService,
    @inject(CacheInvalidationRepository)
    private readonly invalidationRepo: CacheInvalidationRepository
  ) {
    {
      super();
    }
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

  private getUserCacheKeys(userId: string, email: string): string[] {
    return [`user:id:${userId}`, `user:email:${email}`];
  }

  private async invalidateUserCache(
    userId: string,
    email: string,
    tx?: PrismaTransactionClient
  ): Promise<void> {
    const keys = this.getUserCacheKeys(userId, email);
    await Promise.all(keys.map(async (key) => this.cacheService.delete(key)));
    await this.invalidationRepo.createEvent(keys, tx || this.prisma);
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
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { email: true },
      });

      if (!user) return;

      await this.prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: userId },
          data: { stripeCustomerId },
        });

        await this.invalidateUserCache(userId, user.email, tx);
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
    const { email, userId } = data;

    let key: string;
    if (userId) {
      key = `user:id:${userId}`;
    } else if (email) {
      key = `user:email:${email}`;
    } else {
      return null;
    }
    return this.cacheService.getOrSet(key, 3600, async () => {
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

      const user = await db.user.findUnique({
        where: { id: userID },
        select: { email: true },
      });

      if (!user) return;

      const sessionWhere: Prisma.SessionWhereInput = { userId: userID };
      if (sessionId) {
        sessionWhere.id = { not: sessionId };
      }

      const sessionsToDelete = await db.session.findMany({
        where: sessionWhere,
        select: { tokenHash: true },
      });

      const userKeys = this.getUserCacheKeys(userID, user.email);
      const sessionKeys = sessionsToDelete.map((s) => `session:${s.tokenHash}`);
      const allKeysToInvalidate = [...userKeys, ...sessionKeys];

      const performUpdate = async (client: PrismaTransactionClient) => {
        await client.user.update({
          where: { id: userID },
          data: { hashedPassword },
        });

        await client.session.deleteMany({
          where: sessionWhere,
        });

        await Promise.all(
          allKeysToInvalidate.map(async (key) => this.cacheService.delete(key))
        );
        await this.invalidationRepo.createEvent(allKeysToInvalidate, client);
      };

      if (tx) {
        await performUpdate(tx);
      } else {
        await this.prisma.$transaction(async (innerTx) => {
          await performUpdate(innerTx);
        });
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
      return await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.update({
          where: { id },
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

        await this.invalidateUserCache(user.id, user.email, tx);

        return this.sanitizeUser(user as User);
      });
    });
  }

  async updateEmailPending(
    id: string,
    email: string
  ): Promise<SanitizedUserType> {
    return this.execute('Update Email Pending', async () => {
      const currentUser = await this.prisma.user.findUnique({
        where: { id },
        select: { email: true },
      });

      if (!currentUser) throw new Error('User not found');

      return await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.update({
          where: { id },
          data: {
            unconfirmedEmail: email,
          },
        });

        await this.invalidateUserCache(user.id, currentUser.email, tx);

        return this.sanitizeUser(user);
      });
    });
  }

  async updateEmail(
    id: string,
    newEmail: string,
    tx?: PrismaTransactionClient
  ): Promise<SanitizedUserType> {
    return this.execute('Update User Email', async () => {
      const currentUser = await (tx || this.prisma).user.findUnique({
        where: { id },
        select: { email: true },
      });

      if (!currentUser) throw new Error('User not found');

      const performUpdate = async (db: PrismaTransactionClient) => {
        const user = await db.user.update({
          where: { id },
          data: { email: newEmail },
        });

        await this.invalidateUserCache(user.id, currentUser.email, db);

        return this.sanitizeUser(user);
      };

      if (tx) {
        return await performUpdate(tx);
      } else {
        return await this.prisma.$transaction(async (innerTx) => {
          return await performUpdate(innerTx);
        });
      }
    });
  }

  async updateVerificationState(
    id: string,
    tx?: PrismaTransactionClient
  ): Promise<SanitizedUserType> {
    return this.execute('Update Email Verification Status', async () => {
      const performUpdate = async (db: PrismaTransactionClient) => {
        const user = await db.user.update({
          where: { id },
          data: { emailVerified: new Date() },
        });

        await this.invalidateUserCache(user.id, user.email, db);

        return this.sanitizeUser(user);
      };

      if (tx) {
        return await performUpdate(tx);
      } else {
        return await this.prisma.$transaction(async (innerTx) => {
          return await performUpdate(innerTx);
        });
      }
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
        const user = await this.prisma.user.findUnique({
          where: { id: userId },
          select: { email: true },
        });

        if (!user) return;

        await this.prisma.$transaction(async (tx) => {
          await tx.user.update({
            where: { id: userId },
            data: { passwordResetAccessToken: accessToken },
          });

          await this.invalidateUserCache(userId, user.email, tx);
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
        const user = await db.user.findFirstOrThrow({
          where: { passwordResetAccessToken: accessToken },
        });

        if (user) {
          await db.user.update({
            where: { id: user.id },
            data: { passwordResetAccessToken: null },
          });

          await this.invalidateUserCache(user.id, user.email, db);

          return user;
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
