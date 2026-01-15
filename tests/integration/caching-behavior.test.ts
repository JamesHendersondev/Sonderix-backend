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

  beforeEach(async () => {
    container.clearInstances();
    userRepository = container.resolve(UserRepository);

    await prisma.cacheInvalidationEvent.deleteMany();
    await prisma.user.deleteMany();
    if (redis.status === 'ready') {
      await redis.flushall();
    }
    vi.clearAllMocks();
  });

  afterEach(async () => {
    await prisma.cacheInvalidationEvent.deleteMany();
    await prisma.user.deleteMany();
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

    const dbUserExists = await prisma.user.findUnique({
      where: { id: user.id },
    });
    if (!dbUserExists) throw new Error('User creation failed in DB');

    const cacheKey = `user:id:${user.id}`;
    const dbSpy = vi.spyOn(prisma.user, 'findUnique');

    const user1 = await userRepository.findFullUser({ userId: user.id });

    if (!user1) throw new Error('user1 is null');
    expect(user1.id).toBe(user.id);
    expect(dbSpy).toHaveBeenCalledTimes(1);

    const cachedVal = await redis.get(cacheKey);
    expect(cachedVal).not.toBeNull();

    dbSpy.mockClear();
    const user2 = await userRepository.findFullUser({ userId: user.id });

    expect(user2).not.toBeNull();
    expect(dbSpy).not.toHaveBeenCalled();

    await userRepository.updateUser(user.id, { name: 'Updated' });
    await processInvalidationEvents();

    const cachedValAfterUpdate = await redis.get(cacheKey);
    expect(cachedValAfterUpdate).toBeNull();

    dbSpy.mockClear();
    const user3 = await userRepository.findFullUser({ userId: user.id });
    expect(user3?.name).toBe('Updated');
    expect(dbSpy).toHaveBeenCalledTimes(1);
  });
});
