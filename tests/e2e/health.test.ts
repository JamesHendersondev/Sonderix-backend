import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../../src/app';
import type { DependencyCheck } from '../../src/modules/health/health.controller';

type HealthRepositoryModule =
  typeof import('@/modules/health/health.repository');

const mockedHealthRepository = vi.hoisted(() => ({
  checkDatabaseStatus: vi.fn<HealthRepositoryModule['checkDatabaseStatus']>(),
  checkRedisStatus: vi.fn<HealthRepositoryModule['checkRedisStatus']>(),
}));

vi.mock('@/modules/health/health.repository', async () => {
  const actual = await vi.importActual<HealthRepositoryModule>(
    '@/modules/health/health.repository'
  );

  return {
    ...actual,
    checkDatabaseStatus: mockedHealthRepository.checkDatabaseStatus,
    checkRedisStatus: mockedHealthRepository.checkRedisStatus,
  };
});

const {
  checkDatabaseStatus: mockedCheckDatabaseStatus,
  checkRedisStatus: mockedCheckRedisStatus,
} = mockedHealthRepository;

beforeEach(async () => {
  const actual = await vi.importActual<HealthRepositoryModule>(
    '@/modules/health/health.repository'
  );

  mockedCheckDatabaseStatus.mockImplementation(actual.checkDatabaseStatus);
  mockedCheckRedisStatus.mockImplementation(actual.checkRedisStatus);
});

afterEach(() => {
  vi.resetAllMocks();
});

describe('test /Health Route', () => {
  it('should return 200 OK when all services are healthy', async () => {
    const res = await request(app).get('/health');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');

    expect(Array.isArray(res.body.checks)).toBe(true);

    const checks: DependencyCheck[] = res.body.checks;
    const dbCheck = checks.find((c: DependencyCheck) => c.name === 'database');
    const redisCheck = checks.find((c: DependencyCheck) => c.name === 'redis');

    if (!dbCheck || !redisCheck) {
      throw new Error('sum of Database or Redis is missing from response');
    }

    expect(dbCheck).toBeDefined();
    expect(dbCheck.status).toBe('ok');

    expect(redisCheck).toBeDefined();
    expect(redisCheck.status).toBe('ok');
  });

  it('should return 503 Service Unavailable when the database is down', async () => {
    mockedCheckDatabaseStatus.mockResolvedValueOnce({
      status: 'error',
      error: 'Connection failed',
    });

    mockedCheckRedisStatus.mockResolvedValueOnce({ status: 'ok' });

    const res = await request(app).get('/health');

    expect(res.status).toBe(503);
    expect(res.body.status).toBe('error');

    const checks: DependencyCheck[] = res.body.checks;
    const dbCheck = checks.find((c: DependencyCheck) => c.name === 'database');

    if (!dbCheck) {
      throw new Error('database check is missing from response');
    }

    expect(dbCheck.status).toBe('error');
    if (dbCheck.status !== 'error') {
      throw new Error('database check did not report an error');
    }
    expect(dbCheck.error).toBe('Connection failed');
  });

  it('should return 503 Service Unavailable when Redis is down', async () => {
    mockedCheckDatabaseStatus.mockResolvedValueOnce({ status: 'ok' });
    mockedCheckRedisStatus.mockResolvedValueOnce({
      status: 'error',
      error: 'Connection failed',
    });

    const res = await request(app).get('/health');

    expect(res.status).toBe(503);
    expect(res.body.status).toBe('error');

    const checks: DependencyCheck[] = res.body.checks;
    const redisCheck = checks.find((c: DependencyCheck) => c.name === 'redis');

    if (!redisCheck) {
      throw new Error('redis check is missing from response');
    }

    expect(redisCheck.status).toBe('error');
    if (redisCheck.status !== 'error') {
      throw new Error('redis check did not report an error');
    }
    expect(redisCheck.error).toBe('Connection failed');
  });
});
