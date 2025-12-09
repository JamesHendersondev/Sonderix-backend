import validateResponse from 'tests/utils/responseValidate';
import { afterEach, describe, it, vi } from 'vitest';

import type { healthRepository } from '@/modules/health/health.repository';

import request from '../utils/Wrapper/request';

type HealthRepositoryInstance = typeof healthRepository;

const mockedHealthRepository = vi.hoisted(() => ({
  healthRepository: {
    checkDatabaseStatus:
      vi.fn<HealthRepositoryInstance['checkDatabaseStatus']>(),
    checkRedisStatus: vi.fn<HealthRepositoryInstance['checkRedisStatus']>(),
  },
}));

vi.mock('@/modules/health/health.repository', () => {
  return mockedHealthRepository;
});

const {
  checkDatabaseStatus: mockedCheckDatabaseStatus,
  checkRedisStatus: mockedCheckRedisStatus,
} = mockedHealthRepository.healthRepository;

describe('test /Health Route', () => {
  afterEach(() => {
    vi.resetAllMocks();
  });
  it('should return 200 OK when all services are healthy', async () => {
    mockedCheckDatabaseStatus.mockResolvedValue({ status: 'ok' });
    mockedCheckRedisStatus.mockResolvedValue({ status: 'ok' });

    const res = await request('global.health');

    validateResponse(res, 'S-HEALTH.CHECK_SUCCESS');
  });

  it('should return 503 Service Unavailable when the database is down', async () => {
    mockedCheckDatabaseStatus.mockResolvedValueOnce({
      status: 'error',
      error: 'Connection failed',
    });

    mockedCheckRedisStatus.mockResolvedValueOnce({ status: 'ok' });

    const res = await request('global.health');

    validateResponse(res, 'S-HEALTH.CHECK_FAILURE');
  });

  it('should return 503 Service Unavailable when Redis is down', async () => {
    mockedCheckDatabaseStatus.mockResolvedValueOnce({ status: 'ok' });
    mockedCheckRedisStatus.mockResolvedValueOnce({
      status: 'error',
      error: 'Connection failed',
    });

    const res = await request('global.health');

    validateResponse(res, 'S-HEALTH.CHECK_FAILURE');
  });
});
