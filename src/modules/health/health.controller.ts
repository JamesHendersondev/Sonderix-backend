import type { Request, Response } from 'express';
import { inject, injectable } from 'tsyringe';

import type { HealthCheckResult } from '@/modules/health/health.repository';
import { HealthRepository } from '@/modules/health/health.repository';
import { BaseController } from '@/shared/utils/base-controller';

type DependencyCheck = HealthCheckResult & {
  name: 'database' | 'redis';
};

@injectable()
class HealthController extends BaseController {
  constructor(
    @inject(HealthRepository)
    private readonly healthRepository: HealthRepository
  ) {
    super();
  }

  private buildTimestamp = () => new Date().toISOString();

  public liveness = (_req: Request, res: Response): void => {
    this.response(res, 'S-HEALTH.CHECK_SUCCESS', {
      status: 'ok',
      timestamp: this.buildTimestamp(),
    });
  };

  public readiness = async (_req: Request, res: Response): Promise<void> => {
    const timestamp = this.buildTimestamp();

    const [databaseResult, redisResult] = await Promise.all([
      this.healthRepository.checkDatabaseStatus(),
      this.healthRepository.checkRedisStatus(),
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

export { HealthController };
