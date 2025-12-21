import type { Prisma, Session } from '@prisma/client';
import { min } from 'date-fns';
import { singleton } from 'tsyringe';

import { env } from '@/config/env';
import { cacheRepository } from '@/modules/auth/auth.cache';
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
  public constructor() {
    super();
  }

  async createSession(userId: string, hashedToken: string): Promise<Session> {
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
        },
      });
    });
  }

  async findSessionByToken(
    refreshToken: string
  ): Promise<Prisma.SessionGetPayload<{ include: { user: true } }> | null> {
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
      await this.prisma.session.delete({
        where: {
          id: sessionId,
        },
      });
    });
    await cacheRepository.clearSessionCache(sessionId);
  }

  async updateSession(
    data: UpdateSession
  ): Promise<Prisma.SessionGetPayload<{ include: { user: true } }> | null> {
    return this.execute('Update Session', async () => {
      return await this.prisma.session.update({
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
    });
  }

  async deleteAllUserSessionsExceptCurrent(
    userId: string,
    currentSessionId: string,
    tx?: PrismaTransactionClient
  ): Promise<void> {
    return this.execute('Delete All User Sessions Except Current', async () => {
      const db = tx || this.prisma;

      const allSessions = await db.session.findMany({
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

      await db.session.deleteMany({
        where: {
          id: {
            in: sessionIdsToDelete,
          },
        },
      });

      const clearPromises = sessionIdsToDelete.map(
        async (sessionId) =>
          await cacheRepository
            .clearSessionCache(sessionId)
            .catch((err: unknown) => {
              console.error(`Failed to clear session ${sessionId}:`, err);
            })
      );

      await Promise.all(clearPromises);
    });
  }

  async findSessionsByUserId(userId: string): Promise<Session[] | null> {
    return this.execute('Find Sessions by User ID', async () => {
      return await this.prisma.session.findMany({
        where: {
          userId,
        },
        orderBy: {
          last_used_at: 'desc',
        },
      });
    });
  }

  async deleteSessionByIdAndUserId(
    sessionId: string,
    userId: string
  ): Promise<void> {
    await this.execute('Delete Session by ID and User ID', async () => {
      await this.prisma.session.deleteMany({
        where: {
          userId,
          id: sessionId,
        },
      });
    });
    await cacheRepository.clearSessionCache(sessionId);
  }
}

export { AuthRepository };
