import prisma from '@/lib/prisma';
import redis from '@/lib/redis';

type HealthCheckResult = { status: 'ok' } | { status: 'error'; error: string };

const checkDatabaseStatus = async (): Promise<HealthCheckResult> => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return { status: 'ok' };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return { status: 'error', error: message };
  }
};

const checkRedisStatus = async (): Promise<HealthCheckResult> => {
  try {
    const response = await redis.ping();
    if (response !== 'PONG') {
      return {
        status: 'error',
        error: `Unexpected ping response: ${response}`,
      };
    }

    return { status: 'ok' };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return { status: 'error', error: message };
  }
};

export { checkDatabaseStatus, checkRedisStatus };
export type { HealthCheckResult };
