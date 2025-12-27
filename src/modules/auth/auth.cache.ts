import type { Session } from '@prisma/client';

import { BaseRepository } from '@/shared/utils/base-repository';

class CacheRepository extends BaseRepository {
  public constructor() {
    super();
  }

  async findSessionById(sessionId: string): Promise<Session | null> {
    const key = `session:${sessionId}`;

    const cache = await this.getCache<Session>(key);

    if (cache) return cache;

    const session = await this.execute(
      'Finding Session Via Session ID',
      async () => {
        return await this.prisma.session.findUnique({
          where: { id: sessionId },
        });
      }
    );

    if (session) {
      await this.setCache(key, session, 3600);
      return session;
    } else {
      return null;
    }
  }

  async clearSessionCache(sessionId: string): Promise<void> {
    await this.deleteCache(`session:${sessionId}`);
  }
}

export const cacheRepository = new CacheRepository();
