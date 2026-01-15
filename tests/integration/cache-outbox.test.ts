import { container } from 'tsyringe';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import prisma from '@/lib/prisma';
import redis from '@/lib/redis';
import { UserRepository } from '@/modules/users/users.repository';
import { processInvalidationEvents } from '@/workers/cache-invalidation.worker';

const userRepository = container.resolve(UserRepository);

const cleanDb = async () => {
  await prisma.cacheInvalidationEvent.deleteMany();

  await prisma.session.deleteMany();
  await prisma.authenticator.deleteMany();
  await prisma.subscription.deleteMany();
  await prisma.verificationToken.deleteMany();
  await prisma.account.deleteMany();

  await prisma.user.deleteMany();
};

describe('Cache Outbox Integration', () => {
  beforeEach(async () => {
    await cleanDb();
    await redis.flushall();
  });

  afterEach(async () => {
    await cleanDb();
    await redis.flushall();
  });

  it('should create an invalidation event when user is updated', async () => {
    const user = await userRepository.createUser({
      email: 'cache-test@example.com',
      name: 'Original Name',
      hashedPassword: 'hash',
    });

    await userRepository.updateUser(user.id, { name: 'Updated Name' });

    const events = await prisma.cacheInvalidationEvent.findMany();
    expect(events).toHaveLength(1);
    expect(events[0].status).toBe('PENDING');

    const keys = events[0].keys;
    expect(keys).toContain(`user:id:${user.id}`);
    expect(keys).toContain(`user:email:${user.email}`);
  });

  it('worker should process pending events and clear redis', async () => {
    const userId = 'user-123';
    const userEmail = 'test@example.com';
    const keyId = `user:id:${userId}`;
    const keyEmail = `user:email:${userEmail}`;

    await redis.set(keyId, 'cached-data');
    await redis.set(keyEmail, 'cached-data');

    await prisma.cacheInvalidationEvent.create({
      data: {
        keys: [keyId, keyEmail],
        status: 'PENDING',
      },
    });

    await processInvalidationEvents();

    const valId = await redis.get(keyId);
    const valEmail = await redis.get(keyEmail);
    expect(valId).toBeNull();
    expect(valEmail).toBeNull();

    const processedEvents = await prisma.cacheInvalidationEvent.findMany();
    expect(processedEvents).toHaveLength(1);
    expect(processedEvents[0].status).toBe('PROCESSED');
    expect(processedEvents[0].processedAt).not.toBeNull();
  });
});
