import type { Request, Response } from 'express';

import type { HealthCheckResult } from '@/modules/health/health.repository';
import { healthRepository } from '@/modules/health/health.repository';
import { BaseController } from '@/shared/utils/base-controller';

export type DependencyCheck = HealthCheckResult & {
  name: 'database' | 'redis';
};

class HealthController extends BaseController {
  // eslint-disable-next-line @typescript-eslint/no-useless-constructor
  constructor() {
    super();
  }

  private buildTimestamp = () => new Date().toISOString();

  public checkHealth = async (_req: Request, res: Response): Promise<void> => {
    const timestamp = this.buildTimestamp();

    const [databaseResult, redisResult] = await Promise.all([
      healthRepository.checkDatabaseStatus(),
      healthRepository.checkRedisStatus(),
    ]);

    const checks: DependencyCheck[] = [
      { name: 'database', ...databaseResult },
      { name: 'redis', ...redisResult },
    ];

    const hasError = checks.some((check) => check.status === 'error');
    if (hasError) {
      this.response(res, 'S-HEALTH.CHECK_FAILURE', {
        status: 'error',
        timestamp,
        checks,
      });
    } else {
      this.response(res, 'S-HEALTH.CHECK_SUCCESS', {
        status: 'ok',
        timestamp,
        checks,
      });
    }
  };
}

const healthController = new HealthController();

export { healthController };
