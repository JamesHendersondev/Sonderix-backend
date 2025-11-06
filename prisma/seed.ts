import { PrismaClient, Role } from '@prisma/client';

loadEnvFile();

import { hashPassword } from '../src/shared/utils/password';
import { loadEnvFile } from 'process';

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
    console.log(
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

  console.log(`Admin user with email ${adminEmail} created successfully.`);
}

main()
  .catch((error) => {
    console.error('Failed to seed admin user:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
