import request from 'supertest';
import validateResponse from 'tests/utils/responseValidate';
import { afterEach, describe, it, vi } from 'vitest';

import app from '@/app';

const BASE_URL = env.TEST_DEFAULT_BASE_PATH;
import { env } from '@/config/env';
import type { HealthRepository } from '@/modules/health/health.repository';

const mockedHealthRepository = vi.hoisted(() => ({
  checkDatabaseStatus: vi.fn<HealthRepository['checkDatabaseStatus']>(),
  checkRedisStatus: vi.fn<HealthRepository['checkRedisStatus']>(),
}));

vi.mock('@/modules/health/health.repository', () => {
  return {
    HealthRepository: vi.fn().mockImplementation(() => mockedHealthRepository),
  };
});

const {
  checkDatabaseStatus: mockedCheckDatabaseStatus,
  checkRedisStatus: mockedCheckRedisStatus,
} = mockedHealthRepository;

describe('test /Health Route', () => {
  afterEach(() => {
    vi.resetAllMocks();
  });

  it('should return 200 OK when all services are healthy', async () => {
    mockedCheckDatabaseStatus.mockResolvedValue({ status: 'ok' });
    mockedCheckRedisStatus.mockResolvedValue({ status: 'ok' });

    const res = await request(app).get(`${BASE_URL}/health`);

    validateResponse(res, 'S-HEALTH.CHECK_SUCCESS');
  });

  it('should return 503 Service Unavailable when the database is down', async () => {
    mockedCheckDatabaseStatus.mockResolvedValueOnce({
      status: 'error',
      error: 'Connection failed',
    });

    mockedCheckRedisStatus.mockResolvedValueOnce({ status: 'ok' });

    const res = await request(app).get(`${BASE_URL}/health`);

    validateResponse(res, 'S-HEALTH.CHECK_FAILURE');
  });

  it('should return 503 Service Unavailable when Redis is down', async () => {
    mockedCheckDatabaseStatus.mockResolvedValueOnce({ status: 'ok' });
    mockedCheckRedisStatus.mockResolvedValueOnce({
      status: 'error',
      error: 'Connection failed',
    });

    const res = await request(app).get(`${BASE_URL}/health`);

    validateResponse(res, 'S-HEALTH.CHECK_FAILURE');
  });
});
