import { loadEnvFile } from '../src/config/envLoader';

loadEnvFile();

import { PrismaClient, Role } from '@prisma/client';

import { logger } from '@/lib/logger';

import { hashPassword } from '../src/shared/utils/password';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD;

  if (!adminEmail || !adminPassword) {
    console.error(
      'ADMIN_EMAIL and ADMIN_PASSWORD must be set before running the seed script.'
    );
    process.exit(1);
  }

  const existingUser = await prisma.user.findUnique({
    where: { email: adminEmail },
  });

  if (existingUser) {
    logger.info(
      `Admin user with email ${adminEmail} already exists. Skipping creation.`
    );
    return;
  }

  const hashedPassword = await hashPassword(adminPassword);

  await prisma.user.create({
    data: {
      email: adminEmail,
      hashedPassword,
      emailVerified: new Date(),
      role: Role.ADMIN,
    },
  });

  logger.info(`Admin user with email ${adminEmail} created successfully.`);
}

try {
  await main();
} catch (error: unknown) {
  logger.error({ error }, 'Failed to run dev seed');
  console.error('Failed to run dev seed:', error);
  process.exit(1);
} finally {
  await prisma.$disconnect();
  logger.info('Disconnected prisma client after dev seed run');
}
