import request from 'supertest';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import type { Job } from 'bullmq';
import prisma from '../../src/lib/prisma';
import emailQueue from '../../src/lib/queue';
import app from '../../src/app';
import type { DependencyCheck } from '../../src/modules/health/health.controller';

const tables = [
  '"VerificationToken"',
  '"Session"',
  '"Authenticator"',
  '"Subscription"',
  '"User"',
];

describe('auth e2e flow', () => {
  beforeEach(async () => {
    await prisma.$executeRawUnsafe(
      `TRUNCATE TABLE ${tables.join(', ')} RESTART IDENTITY CASCADE`
    );
    vi.spyOn(emailQueue, 'add').mockResolvedValue(undefined as unknown as Job);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('registers, logs in, and accesses a protected route', async () => {
    const agent = request(app);
    const userPayload = {
      name: 'Flow User',
      email: 'flow.user@example.com',
      password: 'E2ePassword!234',
    };

    const registerResponse = await agent.post('/register').send(userPayload);

    expect(registerResponse.status).toBe(201);
    expect(registerResponse.body.data).toMatchObject({
      email: userPayload.email,
      name: userPayload.name,
    });

    const userId: string = registerResponse.body.data.id;
    await prisma.user.update({
      where: { id: userId },
      data: { emailVerified: new Date() },
    });

    const loginResponse = await agent.post('/login').send({
      email: userPayload.email,
      password: userPayload.password,
    });

    expect(loginResponse.status).toBe(200);
    expect(loginResponse.body.data.tfaRequired).toBe(false);

    const accessToken: string = loginResponse.body.data.accessToken.accessToken;
    expect(typeof accessToken).toBe('string');
    expect(accessToken.length).toBeGreaterThan(0);

    const unauthorizedMeResponse = await agent.get('/me');
    expect(unauthorizedMeResponse.status).toBe(401);

    const authorizedMeResponse = await agent
      .get('/me')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(authorizedMeResponse.status).toBe(200);
    expect(authorizedMeResponse.body.user).toMatchObject({
      id: userId,
      email: userPayload.email,
      name: userPayload.name,
    });
  });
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

    expect(dbCheck).toBeDefined();
    expect(dbCheck?.status).toBe('ok');

    expect(redisCheck).toBeDefined();
    expect(redisCheck?.status).toBe('ok');
  });
});
