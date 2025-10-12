import { logger } from '@/lib/logger';
import prisma from '@/lib/prisma';

const pingDb = async (): Promise<void> => {
  try {
    await prisma.$connect();
    await prisma.$queryRaw`SELECT 1`;
    logger.info('Database connection verified.');
  } catch (error) {
    logger.error(
      { error },
      'Failed to verify database connectivity. Check DATABASE_URL and database availability.'
    );
    const original = error instanceof Error ? error : new Error(String(error));
    throw new Error('Unable to connect to the database.', {
      cause: original,
    });
  }
};

export default pingDb;
