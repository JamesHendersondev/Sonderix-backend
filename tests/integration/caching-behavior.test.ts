import { container } from 'tsyringe';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import prisma from '@/lib/prisma';
import redis from '@/lib/redis';
import { UserRepository } from '@/modules/users/users.repository';
import { processInvalidationEvents } from '@/workers/cache-invalidation.worker';

const userRepository = container.resolve(UserRepository);

describe('Caching Behavior Integration', () => {
  beforeEach(async () => {
    await prisma.cacheInvalidationEvent.deleteMany();
    await prisma.user.deleteMany();
    await redis.flushall();
    vi.clearAllMocks();
  });

  afterEach(async () => {
    await prisma.cacheInvalidationEvent.deleteMany();
    await prisma.user.deleteMany();
    await redis.flushall();
  });

  it('should cache user profile on read and invalidate on update', async () => {
    const user = await userRepository.createUser({
      email: 'cache-behavior@example.com',
      name: 'Original',
      hashedPassword: 'hash',
    });

    const cacheKey = `user:id:${user.id}`;

    const dbSpy = vi.spyOn(prisma.user, 'findUnique');

    const user1 = await userRepository.findFullUser({ userId: user.id });
    expect(user1).toBeDefined();
    expect(dbSpy).toHaveBeenCalledTimes(1);

    const cachedVal = await redis.get(cacheKey);
    expect(cachedVal).not.toBeNull();
    if (cachedVal === null)
      throw new Error('Expected cached value to be non-null');
    expect(JSON.parse(cachedVal).id).toBe(user.id);

    const user2 = await userRepository.findFullUser({ userId: user.id });
    expect(user2).toBeDefined();

    expect(dbSpy).toHaveBeenCalledTimes(1);

    await userRepository.updateUser(user.id, { name: 'Updated' });

    await processInvalidationEvents();

    const cachedValAfterUpdate = await redis.get(cacheKey);
    expect(cachedValAfterUpdate).toBeNull();

    const user3 = await userRepository.findFullUser({ userId: user.id });
    expect(user3?.name).toBe('Updated');

    expect(dbSpy).toHaveBeenCalledTimes(2);
  });
});
