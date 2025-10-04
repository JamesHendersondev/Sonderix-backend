import redis from '@/lib/redis';
import prisma from '../src/lib/prisma';
import { afterEach } from 'vitest';

const tables = [
  '"VerificationToken"',
  '"Session"',
  '"Authenticator"',
  '"Subscription"',
  '"User"',
];

afterEach(async () => {
  await prisma.$executeRawUnsafe(
    `TRUNCATE TABLE ${tables.join(', ')} RESTART IDENTITY CASCADE`
  );
  await redis.flushall();
});
