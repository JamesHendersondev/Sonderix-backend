import type { CacheInvalidationEvent } from '@prisma/client';
import { singleton } from 'tsyringe';

import {
  BaseRepository,
  type PrismaTransactionClient,
} from '@/shared/utils/base-repository';

@singleton()
class CacheInvalidationRepository extends BaseRepository {
  public constructor() {
    super();
  }

  async createEvent(
    keys: string[],
    tx: PrismaTransactionClient
  ): Promise<void> {
    return this.execute('Create Invalidation Event', async () => {
      await tx.cacheInvalidationEvent.create({
        data: {
          keys,
          status: 'PENDING',
        },
      });
    });
  }

  async findPendingEvents(limit: number): Promise<CacheInvalidationEvent[]> {
    return this.execute('Find Pending Events', async () => {
      return await this.prisma.cacheInvalidationEvent.findMany({
        where: {
          status: 'PENDING',
        },
        orderBy: {
          createdAt: 'asc',
        },
        take: limit,
      });
    });
  }

  async markProcessed(ids: string[]): Promise<void> {
    return this.execute('Mark Events Processed', async () => {
      await this.prisma.cacheInvalidationEvent.updateMany({
        where: {
          id: { in: ids },
        },
        data: {
          status: 'PROCESSED',
          processedAt: new Date(),
        },
      });
    });
  }
}

export { CacheInvalidationRepository };
