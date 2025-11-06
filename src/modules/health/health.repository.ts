import prisma from '@/lib/prisma';
import redis from '@/lib/redis';
import { BaseRepository } from '@/shared/utils/base-repository';

type HealthCheckResult = { status: 'ok' } | { status: 'error'; error: string };

class HealthRepository extends BaseRepository {
  public constructor() {
    super(prisma);
  }

  async checkDatabaseStatus(): Promise<HealthCheckResult> {
    await this.prisma.$queryRaw`SELECT 1`;
    return { status: 'ok' };
  }

  async checkRedisStatus(): Promise<HealthCheckResult> {
    const response = await redis.ping();
    if (response !== 'PONG') {
      return {
        status: 'error',
        error: `Unexpected ping response: ${response}`,
      };
    }

    return { status: 'ok' };
  }
}

export const healthRepository = new HealthRepository();
export type { HealthCheckResult };
