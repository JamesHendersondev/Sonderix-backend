import type { Server } from 'http';
import readline from 'readline';

import { env } from '@/config/env';
import { logger } from '@/lib/logger';
import prisma from '@/lib/prisma';
import redis from '@/lib/redis';
import { redisSubscriber } from '@/lib/redis-subscriber';
import { stopCacheWorker } from '@/workers/cache-invalidation.worker';

const GRACEFUL_SHUTDOWN_TIMEOUT = env.GRACEFUL_SHUTDOWN_TIMEOUT || 15000;

const cleanupAndExit = async () => {
  logger.info('Initiating graceful shutdown sequence...');

  stopCacheWorker();
  logger.info('Cache worker stopped.');

  await redisSubscriber.disconnect();
  logger.info('Redis subscriber disconnected.');

  try {
    await prisma.$disconnect();
    logger.info('Prisma database connection closed.');
  } catch (err) {
    logger.error({ err }, 'Error disconnecting from Prisma.');
  }

  try {
    if (['ready', 'connecting', 'connect'].includes(redis.status)) {
      await redis.quit();
      logger.info('Redis connection closed.');
    }
  } catch (err) {
    logger.error({ err }, 'Error disconnecting from Redis.');
  }

  logger.info('Shutdown sequence completed.');
};

export const shutdown = (server: Server) => {
  logger.warn(`Received signal. Shutting down gracefully...`);

  server.close(() => {
    logger.info('Server closed. All connections terminated.');
    cleanupAndExit()
      .then(() => {
        // eslint-disable-next-line n/no-process-exit
        process.exit(0);
      })
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        logger.error(`Error during cleanup: ${msg}`);
        // eslint-disable-next-line n/no-process-exit
        process.exit(1);
      });
  });

  setTimeout(() => {
    logger.error(
      'Could not close connections in time, forcefully shutting down.'
    );
    // eslint-disable-next-line n/no-process-exit
    process.exit(1);
  }, GRACEFUL_SHUTDOWN_TIMEOUT);
};

const terminateAlert = (server: Server) => {
  readline.emitKeypressEvents(process.stdin);
  if (process.stdin.isTTY) process.stdin.setRawMode(true);

  process.stdin.on('keypress', (str: string, key?: { sequence?: string }) => {
    if (key?.sequence === '\u0003') {
      shutdown(server);
    }
  });
};

export default terminateAlert;
