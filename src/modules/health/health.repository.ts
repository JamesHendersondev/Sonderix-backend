import { singleton } from 'tsyringe';

import redis from '@/lib/redis';
import { BaseRepository } from '@/shared/utils/base-repository';

type HealthCheckResult = { status: 'ok' } | { status: 'error'; error: string };

@singleton()
class HealthRepository extends BaseRepository {
  public constructor() {
    super();
  }

  async checkDatabaseStatus(): Promise<HealthCheckResult> {
    return this.execute('Checking Database Status', async () => {
      await this.prisma.$queryRaw`SELECT 1`;
      return { status: 'ok' };
    });
  }

  async checkRedisStatus(): Promise<HealthCheckResult> {
    return this.execute('checking Redis Cache Status', async () => {
      const response = await redis.ping();
      if (response !== 'PONG') {
        return {
          status: 'error',
          error: `Unexpected ping response: ${String(response)}`,
        };
      }

      return { status: 'ok' };
    });
  }
}

export { HealthRepository };
export type { HealthCheckResult };
