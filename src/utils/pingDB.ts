import { logger } from '@/lib/logger';
import prisma from '@/lib/prisma';

const pingDb = async () => {
  try {
    await prisma.$connect();
    logger.info('Database connection successful!');
  } catch (error) {
    throw new Error('❌ Database connection failed', { cause: error });
  } finally {
    await prisma.$disconnect();
  }
};

export default pingDb;
