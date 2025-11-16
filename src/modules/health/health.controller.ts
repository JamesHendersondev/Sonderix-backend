import type { Request, Response } from 'express';

import type { HealthCheckResult } from '@/modules/health/health.repository';
import { healthRepository } from '@/modules/health/health.repository';
import sendResponse from '@/shared/utils/response.util';

export type DependencyCheck = HealthCheckResult & {
  name: 'database' | 'redis';
};

const buildTimestamp = () => new Date().toISOString();

const checkHealth = async (_req: Request, res: Response): Promise<void> => {
  const timestamp = buildTimestamp();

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
    sendResponse(res, 'S-HEALTH.CHECK_FAILURE', {
      status: 'error',
      timestamp,
      checks,
    });
  } else {
    sendResponse(res, 'S-HEALTH.CHECK_SUCCESS', {
      status: 'ok',
      timestamp,
      checks,
    });
  }
};

export { checkHealth };
