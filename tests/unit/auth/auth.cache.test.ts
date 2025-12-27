import type { Session } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const redisMock = vi.hoisted(() => ({
  get: vi.fn(),
  set: vi.fn(),
  del: vi.fn(),
  setex: vi.fn(),
}));

vi.mock('@/lib/redis', () => ({
  default: redisMock,
}));

const prismaMock = vi.hoisted(() => ({
  session: {
    findUnique: vi.fn(),
  },
}));

vi.mock('@/lib/prisma', () => ({
  default: prismaMock,
}));

import { cacheRepository } from '@/modules/auth/auth.cache';

const makeSession = (overrides: Partial<Session> = {}): Session =>
  ({
    id: 'session-123',
    userId: 'user-123',
    token_hash: 'token-hash',
    prev_token_hash: 'prev-token-hash',
    prev_token_consumed: false,
    prev_token_grace_until: null,
    rotation_counter: 0,
    issued_at: '2024-01-01T00:00:00.000Z',
    expires: '2024-01-02T00:00:00.000Z',
    last_used_at: '2024-01-01T00:15:00.000Z',
    ipAddress: null,
    userAgent: 'firefox',
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
    ...overrides,
  }) as unknown as Session;

describe('Test Suite for Auth Cache', () => {
  beforeEach(() => {
    redisMock.get.mockReset();
    redisMock.set.mockReset();
    redisMock.del.mockReset();
    redisMock.setex.mockReset();
    prismaMock.session.findUnique.mockReset();
  });

  it('findSessionById should return a cached session on a cache hit', async () => {
    const sessionId = 'some-id';
    const cachedSession = makeSession({ id: sessionId });
    const payload = JSON.stringify(cachedSession);

    redisMock.get.mockResolvedValue(payload);

    const result = await cacheRepository.findSessionById(sessionId);

    expect(redisMock.get).toHaveBeenCalledTimes(1);
    expect(redisMock.get).toHaveBeenCalledWith(`session:${sessionId}`);
    expect(prismaMock.session.findUnique).not.toHaveBeenCalled();
    expect(result).toEqual(JSON.parse(payload));
  });

  it('findSessionById should fetch from DB and populate cache on a cache miss', async () => {
    const sessionId = 'some-id';
    const freshSession = makeSession({ id: sessionId });

    redisMock.get.mockResolvedValue(null);
    prismaMock.session.findUnique.mockResolvedValue(freshSession);

    const result = await cacheRepository.findSessionById(sessionId);

    expect(redisMock.get).toHaveBeenCalledTimes(1);
    expect(redisMock.get).toHaveBeenCalledWith(`session:${sessionId}`);
    expect(prismaMock.session.findUnique).toHaveBeenCalledTimes(1);
    expect(prismaMock.session.findUnique).toHaveBeenCalledWith({
      where: { id: sessionId },
    });
    expect(redisMock.setex).toHaveBeenCalledTimes(1);
    expect(redisMock.setex).toHaveBeenCalledWith(
      `session:${sessionId}`,
      3600,
      JSON.stringify(freshSession)
    );
    expect(result).toEqual(freshSession);
  });

  it('clearSessionCache should delete the correct key from Redis', async () => {
    const sessionId = 'some-id';

    await cacheRepository.clearSessionCache(sessionId);

    expect(redisMock.del).toHaveBeenCalledTimes(1);
    expect(redisMock.del).toHaveBeenCalledWith(`session:${sessionId}`);
  });
});
