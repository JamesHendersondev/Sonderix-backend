import { container } from 'tsyringe';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.unmock('@/shared/services/cache.service');
vi.unmock('@/lib/redis');
vi.unmock('tsyringe');
vi.unmock('@/modules/users/users.repository');

import prisma from '@/lib/prisma';
import redis from '@/lib/redis';
import { UserRepository } from '@/modules/users/users.repository';
import { processInvalidationEvents } from '@/workers/cache-invalidation.worker';

describe('Caching Behavior Integration', () => {
  let userRepository: UserRepository;

  const cleanDb = async () => {
    await prisma.cacheInvalidationEvent.deleteMany();

    await prisma.session.deleteMany();
    await prisma.authenticator.deleteMany();
    await prisma.subscription.deleteMany();
    await prisma.verificationToken.deleteMany();
    await prisma.account.deleteMany();

    await prisma.user.deleteMany();
  };

  beforeEach(async () => {
    container.clearInstances();
    userRepository = container.resolve(UserRepository);

    await cleanDb();
    if (redis.status === 'ready') {
      await redis.flushall();
    }
    vi.clearAllMocks();
  });

  afterEach(async () => {
    await cleanDb();
    if (redis.status === 'ready') {
      await redis.flushall();
    }
  });

  it('should cache user profile on read and invalidate on update', async () => {
    const user = await userRepository.createUser({
      email: 'cache-behavior@example.com',
      name: 'Original',
      hashedPassword: 'hash',
    });

    const cacheKey = `user:id:${user.id}`;

    const user1 = await userRepository.findFullUser({ userId: user.id });

    if (!user1) throw new Error('user1 is null');
    expect(user1.id).toBe(user.id);
    expect(user1.name).toBe('Original');

    const cachedVal = await redis.get(cacheKey);
    expect(cachedVal).not.toBeNull();

    if (typeof cachedVal !== 'string') {
      throw new Error('Cache value is not a string');
    }

    const parsedCache = JSON.parse(cachedVal) as { id: string };
    expect(parsedCache.id).toBe(user.id);

    await userRepository.updateUser(user.id, { name: 'Updated' });
    await processInvalidationEvents();

    const cachedValAfterUpdate = await redis.get(cacheKey);
    expect(cachedValAfterUpdate).toBeNull();

    const user3 = await userRepository.findFullUser({ userId: user.id });
    expect(user3?.name).toBe('Updated');

    const cachedValFinal = await redis.get(cacheKey);
    expect(cachedValFinal).not.toBeNull();

    if (typeof cachedValFinal !== 'string') {
      throw new Error('Cache value is not a string');
    }

    const parsedCacheFinal = JSON.parse(cachedValFinal) as { name: string };
    expect(parsedCacheFinal.name).toBe('Updated');
  });
});
