/* eslint-disable @typescript-eslint/no-unsafe-assignment */
import request from 'supertest';
import { container } from 'tsyringe';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import app from '@/app';
import { env } from '@/config/env';
import { HealthRepository } from '@/modules/health/health.repository';

const BASE_URL = env.TEST_DEFAULT_BASE_PATH;

describe('Health Check Endpoints', () => {
  let healthRepository: HealthRepository;

  beforeEach(() => {
    healthRepository = container.resolve(HealthRepository);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('GET /healthz', () => {
    it('should return 200 OK without checking dependencies', async () => {
      const dbSpy = vi.spyOn(healthRepository, 'checkDatabaseStatus');
      const redisSpy = vi.spyOn(healthRepository, 'checkRedisStatus');

      const response = await request(app).get(`${BASE_URL}/healthz`);

      expect(response.status).toBe(200);
      const { data } = response.body;
      expect(data.status).toBe('ok');
      expect(data.timestamp).toBeDefined();
      expect(data.checks).toBeUndefined();

      expect(dbSpy).not.toHaveBeenCalled();
      expect(redisSpy).not.toHaveBeenCalled();
    });
  });

  describe('GET /readyz', () => {
    it('should return 200 OK when all dependencies are healthy', async () => {
      vi.spyOn(healthRepository, 'checkDatabaseStatus').mockResolvedValue({
        status: 'ok',
      });

      vi.spyOn(healthRepository, 'checkRedisStatus').mockResolvedValue({
        status: 'ok',
      });

      const response = await request(app).get(`${BASE_URL}/readyz`);

      expect(response.status).toBe(200);
      const { data } = response.body;
      expect(data.status).toBe('ok');
      expect(data.checks).toHaveLength(2);
    });

    it('should return 503 when database is unavailable', async () => {
      vi.spyOn(healthRepository, 'checkDatabaseStatus').mockResolvedValue({
        status: 'error',
        error: 'Connection timeout',
      });

      vi.spyOn(healthRepository, 'checkRedisStatus').mockResolvedValue({
        status: 'ok',
      });

      const response = await request(app).get(`${BASE_URL}/readyz`);

      expect(response.status).toBe(503);
      const { data } = response.body;
      expect(data.status).toBe('error');
      expect(data.checks).toEqual(
        expect.arrayContaining([
          { name: 'database', status: 'error', error: 'Connection timeout' },
          { name: 'redis', status: 'ok' },
        ])
      );
    });
  });

  describe('GET /health', () => {
    it('should behave identically to /readyz', async () => {
      vi.spyOn(healthRepository, 'checkDatabaseStatus').mockResolvedValue({
        status: 'ok',
      });

      vi.spyOn(healthRepository, 'checkRedisStatus').mockResolvedValue({
        status: 'ok',
      });

      const response = await request(app).get(`${BASE_URL}/health`);

      expect(response.status).toBe(200);
      const { data } = response.body;
      expect(data.status).toBe('ok');
    });
  });
});
