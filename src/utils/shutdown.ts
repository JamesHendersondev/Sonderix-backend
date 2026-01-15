import type { Server } from 'http';
import readline from 'readline';

import { env } from '@/config/env';
import { logger } from '@/lib/logger';
import { redisSubscriber } from '@/lib/redis-subscriber';
import { stopCacheWorker } from '@/workers/cache-invalidation.worker';

const GRACEFUL_SHUTDOWN_TIMEOUT = env.GRACEFUL_SHUTDOWN_TIMEOUT || 15000;

const cleanupAndExit = async () => {
  logger.info('Shutting down database...');
  await new Promise((res) => setTimeout(res, 2500));
  stopCacheWorker();
  void redisSubscriber.disconnect();
  logger.info('Database closed');
  throw new Error('CLEANUP_COMPLETE');
};

export const shutdown = (server: Server) => {
  logger.warn(`Received signal. Shutting down gracefully...`);

  server.close(() => {
    logger.info('Server closed. All connections terminated.');
    cleanupAndExit()
      .then(() => {
        throw new Error('EXIT:0');
      })
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        logger.error(`Error during cleanup: ${msg}`);
        throw err;
      });
  });

  setTimeout(() => {
    logger.error(
      'Could not close connections in time, forcefully shutting down.'
    );
    throw new Error('FORCE_SHUTDOWN');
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
