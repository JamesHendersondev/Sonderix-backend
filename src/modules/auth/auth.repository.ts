import type {
  Account,
  Prisma,
  Session,
  User,
  UserStatus,
} from '@prisma/client';
import { min } from 'date-fns';
import { inject, singleton } from 'tsyringe';

import { env } from '@/config/env';
import type { CreateAccountInput } from '@/modules/auth/auth.types';
import { CacheInvalidationRepository } from '@/modules/cache/cache-invalidation.repository';
import { UserRepository } from '@/modules/users/users.repository';
import { CacheService } from '@/shared/services/cache.service';
import type { PrismaTransactionClient } from '@/shared/utils/base-repository';
import { BaseRepository } from '@/shared/utils/base-repository';

type UpdateSession = {
  sessionId: string;
  tokenHash: string;
  previousTokenHash: string;
  previousTokenConsumed?: boolean;
  previousTokenGraceUntil?: Date;
  rotationCounter: number;
};

@singleton()
class AuthRepository extends BaseRepository {
  constructor(
    @inject(UserRepository) private readonly userRepository: UserRepository,
    @inject(CacheService) private readonly cacheService: CacheService,
    @inject(CacheInvalidationRepository)
    private readonly invalidationRepo: CacheInvalidationRepository
  ) {
    super();
  }

  private async invalidateUserCache(
    userId: string,
    email: string,
    tx?: PrismaTransactionClient
  ): Promise<void> {
    const keys = [`user:id:${userId}`, `user:email:${email}`];
    await Promise.all(keys.map(async (key) => this.cacheService.delete(key)));
    await this.invalidationRepo.createEvent(keys, tx || this.prisma);
  }

  async createSession(
    userId: string,
    hashedToken: string,
    ip: { address: string; country: string }
  ): Promise<Session> {
    return this.execute('Create Session', async () => {
      const now = Date.now();
      return await this.prisma.session.create({
        data: {
          userId,
          tokenHash: hashedToken,
          expires: min([
            new Date(now + env.REFRESH_TOKEN_ABSOLUTE_TTL * 1000),
            new Date(now + env.REFRESH_TOKEN_IDLE_TTL * 1000),
          ]),
          ipAddress: ip.address,
          ipCountry: ip.country,
        },
      });
    });
  }

  async findSessionByToken(
    refreshToken: string
  ): Promise<Prisma.SessionGetPayload<{ include: { user: true } }> | null> {
    const key = `session:${refreshToken}`;
    return this.cacheService.getOrSet(key, 3600, async () => {
      return this.execute('Find Session by Token', async () => {
        return await this.prisma.session.findFirst({
          where: {
            OR: [
              { tokenHash: refreshToken },
              { previousTokenHash: refreshToken },
            ],
          },
          include: {
            user: true,
          },
        });
      });
    });
  }

  async findSessionBySessionId(
    id: string
  ): Promise<Prisma.SessionGetPayload<{ include: { user: true } }> | null> {
    return this.execute('Find Session by Session ID', async () => {
      return await this.prisma.session.findFirst({
        where: {
          id,
        },
        include: {
          user: true,
        },
      });
    });
  }

  async deleteSession(sessionId: string): Promise<void> {
    await this.execute('Delete Session', async () => {
      const session = await this.prisma.session.findUnique({
        where: { id: sessionId },
        select: { tokenHash: true },
      });

      if (!session) return;

      await this.prisma.$transaction(async (tx) => {
        await tx.session.delete({
          where: { id: sessionId },
        });

        await this.invalidationRepo.createEvent(
          [`session:${session.tokenHash}`],
          tx
        );
      });
    });
  }

  async updateSession(
    data: UpdateSession
  ): Promise<Prisma.SessionGetPayload<{ include: { user: true } }> | null> {
    return this.execute('Update Session', async () => {
      return await this.prisma.$transaction(async (tx) => {
        const updated = await this.prisma.session.update({
          where: {
            id: data.sessionId,
          },
          data: {
            tokenHash: data.tokenHash,
            previousTokenHash: data.previousTokenHash,
            previousTokenConsumed: data.previousTokenConsumed
              ? data.previousTokenConsumed
              : false,
            previousTokenGraceUntil: data.previousTokenGraceUntil
              ? data.previousTokenGraceUntil
              : null,
            rotationCounter: data.rotationCounter,
          },
          include: {
            user: true,
          },
        });
        await this.invalidationRepo.createEvent(
          [`session:${data.tokenHash}`],
          tx
        );
        return updated;
      });
    });
  }

  async deleteAllUserSessionsExceptCurrent(
    userId: string,
    currentSessionId: string,
    tx?: PrismaTransactionClient
  ): Promise<void> {
    return this.execute('Delete All User Sessions Except Current', async () => {
      const db = tx || this.prisma;

      const sessions = await db.session.findMany({
        where: { userId, id: { not: currentSessionId } },
        select: { id: true, tokenHash: true },
      });

      if (sessions.length === 0) return;

      const idsToDelete = sessions.map((s) => s.id);
      const keysToInvalidate = sessions.map((s) => `session:${s.tokenHash}`);

      if (tx) {
        await tx.session.deleteMany({
          where: { id: { in: idsToDelete } },
        });
        await this.invalidationRepo.createEvent(keysToInvalidate, tx);
      } else {
        await this.prisma.$transaction(async (innerTx) => {
          await innerTx.session.deleteMany({
            where: { id: { in: idsToDelete } },
          });
          await this.invalidationRepo.createEvent(keysToInvalidate, innerTx);
        });
      }
    });
  }

  async findSessionsByUserId(userId: string): Promise<Session[] | null> {
    return this.execute('Find Sessions by User ID', async () => {
      return await this.prisma.session.findMany({
        where: {
          userId,
        },
        orderBy: {
          lastUsedAt: 'desc',
        },
      });
    });
  }

  async deleteSessionByIdAndUserId(
    sessionId: string,
    userId: string
  ): Promise<void> {
    await this.execute('Delete Session by ID and User ID', async () => {
      const session = await this.prisma.session.findFirst({
        where: { id: sessionId, userId },
        select: { tokenHash: true },
      });

      if (!session) return;

      await this.prisma.$transaction(async (tx) => {
        await tx.session.deleteMany({
          where: { userId, id: sessionId },
        });

        await this.invalidationRepo.createEvent(
          [`session:${session.tokenHash}`],
          tx
        );
      });
    });
  }

  async incrementFailedAttempts(userId: string): Promise<{
    failedLoginAttempts: number;
    failedLoginTry: number;
    statusChangeTime: Date | null;
  } | null> {
    return this.execute('Updating Login attempts', async () => {
      return await this.prisma.$transaction(async (tx) => {
        const currentTime = new Date();

        const user = await tx.user.update({
          where: { id: userId },
          data: {
            failedLoginAttempts: {
              increment: 1,
            },
            lastFailedLoginAt: currentTime,
          },
          select: {
            email: true,
            failedLoginAttempts: true,
            failedLoginTry: true,
            statusChangeTime: true,
          },
        });

        if (user.failedLoginAttempts >= env.USER_MAX_LOGIN_COUNT) {
          const lockedUser = await tx.user.update({
            where: { id: userId },
            data: {
              status: 'TEMP_LOCKED',
              statusChangeTime: currentTime,
              failedLoginTry: {
                increment: 1,
              },
            },
            select: {
              failedLoginTry: true,
              statusChangeTime: true,
            },
          });

          await this.invalidateUserCache(userId, user.email, tx);

          return {
            failedLoginAttempts: user.failedLoginAttempts,
            failedLoginTry: lockedUser.failedLoginTry,
            statusChangeTime: lockedUser.statusChangeTime,
          };
        }

        return {
          failedLoginAttempts: user.failedLoginAttempts,
          failedLoginTry: user.failedLoginTry,
          statusChangeTime: user.statusChangeTime,
        };
      });
    });
  }

  async lockUserAccount(userId: string, status: UserStatus): Promise<void> {
    return this.execute('Lock User Account', async () => {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { email: true },
      });

      if (!user) return;

      await this.prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: userId },
          data: {
            status: status,
          },
        });

        await this.invalidateUserCache(userId, user.email, tx);
      });
    });
  }

  async resetFailedAttempts(
    userId: string,
    unlockAccount: boolean = false
  ): Promise<void> {
    return this.execute(
      'Resets failedLoginAttempts and optionally unlocks account',
      async () => {
        const user = await this.prisma.user.findUnique({
          where: { id: userId },
          select: { email: true },
        });

        if (!user) return;

        await this.prisma.$transaction(async (tx) => {
          if (unlockAccount) {
            await tx.user.update({
              where: { id: userId },
              data: {
                failedLoginAttempts: 0,
                lastFailedLoginAt: null,
                failedLoginTry: 0,
                status: 'ACTIVE',
                statusChangeTime: new Date(),
              },
            });
          } else {
            await tx.user.update({
              where: { id: userId },
              data: {
                failedLoginAttempts: 0,
                lastFailedLoginAt: null,
                status: 'ACTIVE',
                statusChangeTime: new Date(),
              },
            });
          }

          await this.invalidateUserCache(userId, user.email, tx);
        });
      }
    );
  }

  async findUserByProvider(
    provider: string,
    providerAccountId: string
  ): Promise<User | null> {
    return this.execute('Find User by Provider', async () => {
      return await this.prisma.user.findFirst({
        where: {
          accounts: {
            some: {
              provider,
              providerAccountId,
            },
          },
        },
      });
    });
  }

  async createAccount(data: CreateAccountInput): Promise<Account> {
    return this.execute('Create Account', async () => {
      return await this.prisma.account.create({
        data: {
          userId: data.userId,
          type: data.type,
          provider: data.provider,
          providerAccountId: data.providerAccountId,
          refresh_token: data.refresh_token,
          access_token: data.access_token,
          expires_at: data.expires_at,
          token_type: data.token_type,
          scope: data.scope,
          id_token: data.id_token,
          session_state: data.session_state,
        },
      });
    });
  }
}

export { AuthRepository };
