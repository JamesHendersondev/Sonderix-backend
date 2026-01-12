import request from 'supertest';
import { container } from 'tsyringe';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import app from '@/app';
import { env } from '@/config/env';
import { HealthRepository } from '@/modules/health/health.repository';

const BASE_URL = env.TEST_DEFAULT_BASE_PATH;

interface HealthCheckItem {
  name: string;
  status: string;
  error?: string;
}

interface HealthResponseData {
  status: string;
  timestamp: string;
  checks?: HealthCheckItem[];
}

interface HealthApiResponse {
  code: string;
  message: string;
  data: HealthResponseData;
}

describe('Health Check Endpoints', () => {
  let healthRepository: HealthRepository;

  beforeEach(() => {
    healthRepository = container.resolve(HealthRepository);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('GET /healthz (Liveness)', () => {
    it('should return 200 OK with minimal status', async () => {
      const dbSpy = vi.spyOn(healthRepository, 'checkDatabaseStatus');
      const redisSpy = vi.spyOn(healthRepository, 'checkRedisStatus');

      const response = await request(app).get(`${BASE_URL}/healthz`);
      const body = response.body as HealthApiResponse;

      expect(response.status).toBe(200);
      expect(body.code).toBe('HEALTH_CHECK_OK');

      expect(body.data.status).toBe('ok');
      expect(body.data.timestamp).toBeDefined();
      expect(new Date(body.data.timestamp).toISOString()).toBe(
        body.data.timestamp
      );
      expect(body.data.checks).toBeUndefined();

      expect(dbSpy).not.toHaveBeenCalled();
      expect(redisSpy).not.toHaveBeenCalled();
    });
  });

  describe('GET /readyz (Readiness)', () => {
    it('should return 200 OK when all dependencies are healthy', async () => {
      vi.spyOn(healthRepository, 'checkDatabaseStatus').mockResolvedValue({
        status: 'ok',
      });
      vi.spyOn(healthRepository, 'checkRedisStatus').mockResolvedValue({
        status: 'ok',
      });

      const response = await request(app).get(`${BASE_URL}/readyz`);
      const body = response.body as HealthApiResponse;

      expect(response.status).toBe(200);
      expect(body.code).toBe('HEALTH_CHECK_OK');

      expect(body.data.status).toBe('ok');
      expect(body.data.checks).toHaveLength(2);
      expect(body.data.checks).toEqual(
        expect.arrayContaining([
          { name: 'database', status: 'ok' },
          { name: 'redis', status: 'ok' },
        ])
      );
    });

    it('should return 503 when Database is down', async () => {
      vi.spyOn(healthRepository, 'checkDatabaseStatus').mockResolvedValue({
        status: 'error',
        error: 'Connection timeout',
      });
      vi.spyOn(healthRepository, 'checkRedisStatus').mockResolvedValue({
        status: 'ok',
      });

      const response = await request(app).get(`${BASE_URL}/readyz`);
      const body = response.body as HealthApiResponse;

      expect(response.status).toBe(503);
      expect(body.code).toBe('HEALTH_CHECK_NOT_OK');

      expect(body.data.status).toBe('error');
      expect(body.data.checks).toEqual(
        expect.arrayContaining([
          { name: 'database', status: 'error', error: 'Connection timeout' },
          { name: 'redis', status: 'ok' },
        ])
      );
    });

    it('should return 503 when Redis is down', async () => {
      vi.spyOn(healthRepository, 'checkDatabaseStatus').mockResolvedValue({
        status: 'ok',
      });
      vi.spyOn(healthRepository, 'checkRedisStatus').mockResolvedValue({
        status: 'error',
        error: 'ECONNREFUSED',
      });

      const response = await request(app).get(`${BASE_URL}/readyz`);
      const body = response.body as HealthApiResponse;

      expect(response.status).toBe(503);
      expect(body.code).toBe('HEALTH_CHECK_NOT_OK');

      expect(body.data.status).toBe('error');
      expect(body.data.checks).toEqual(
        expect.arrayContaining([
          { name: 'database', status: 'ok' },
          { name: 'redis', status: 'error', error: 'ECONNREFUSED' },
        ])
      );
    });

    it('should return 503 when BOTH dependencies are down', async () => {
      vi.spyOn(healthRepository, 'checkDatabaseStatus').mockResolvedValue({
        status: 'error',
        error: 'DB Down',
      });
      vi.spyOn(healthRepository, 'checkRedisStatus').mockResolvedValue({
        status: 'error',
        error: 'Redis Down',
      });

      const response = await request(app).get(`${BASE_URL}/readyz`);
      const body = response.body as HealthApiResponse;

      expect(response.status).toBe(503);
      expect(body.data.status).toBe('error');
      expect(body.data.checks).toHaveLength(2);
      expect(body.data.checks).toEqual(
        expect.arrayContaining([
          { name: 'database', status: 'error', error: 'DB Down' },
          { name: 'redis', status: 'error', error: 'Redis Down' },
        ])
      );
    });
  });

  describe('GET /health (Legacy)', () => {
    it('should mirror /readyz behavior (Success)', async () => {
      vi.spyOn(healthRepository, 'checkDatabaseStatus').mockResolvedValue({
        status: 'ok',
      });
      vi.spyOn(healthRepository, 'checkRedisStatus').mockResolvedValue({
        status: 'ok',
      });

      const response = await request(app).get(`${BASE_URL}/health`);
      const body = response.body as HealthApiResponse;

      expect(response.status).toBe(200);
      expect(body.data.status).toBe('ok');
      expect(body.data.checks).toHaveLength(2);
    });

    it('should mirror /readyz behavior (Failure)', async () => {
      vi.spyOn(healthRepository, 'checkDatabaseStatus').mockResolvedValue({
        status: 'error',
        error: 'Fatal Error',
      });
      vi.spyOn(healthRepository, 'checkRedisStatus').mockResolvedValue({
        status: 'ok',
      });

      const response = await request(app).get(`${BASE_URL}/health`);
      const body = response.body as HealthApiResponse;

      expect(response.status).toBe(503);
      expect(body.data.status).toBe('error');
    });
  });
});
