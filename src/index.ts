import '@/lib/tracing';
import '@/container';

import { type Server } from 'http';

import app from '@/app';
import { env } from '@/config/env';
import { logger } from '@/lib/logger';
import { startMetricsCollection } from '@/lib/metrics';
import prisma from '@/lib/prisma';
import emailQueue from '@/lib/queue';
import { redisSubscriber } from '@/lib/redis-subscriber';
import { warmSessionCache } from '@/utils/cache-warmer';
import initialization from '@/utils/initialization';
import terminateAlert, { shutdown } from '@/utils/shutdown';
import { startCacheWorker } from '@/workers/cache-invalidation.worker';

const main = async () => {
  try {
    // Run initialization checks
    await initialization();

    // Start the server after successful initialization
    const server: Server = app.listen(env.PORT, () => {
      console.log(`Server is running on http://localhost:${env.PORT}`);
      console.log(`Environment: ${env.NODE_ENV}`);

      void warmSessionCache();
    });

    startMetricsCollection(prisma, emailQueue);
    startCacheWorker();
    await redisSubscriber.subscribe();
    // Error handlers
    process.on('unhandledRejection', (reason: unknown) => {
      const error =
        reason instanceof Error ? reason : new Error(String(reason));
      logger.fatal(
        error,
        'FATAL: Unhandled Rejection. Initiating graceful shutdown.'
      );
      shutdown(server);
    });

    process.on('uncaughtException', (error: Error) => {
      logger.fatal(
        error,
        'FATAL: Uncaught Exception. Initiating graceful shutdown.'
      );
      shutdown(server);
    });

    if (env.NODE_ENV === 'production') {
      terminateAlert(server);
    }
  } catch (error: unknown) {
    const err = error instanceof Error ? error : new Error(String(error));
    logger.fatal(err, 'Initialization failed. Server will not start.');
    throw err;
  }
};

// eslint-disable-next-line unicorn/prefer-top-level-await
main().catch((err: unknown) => {
  const error = err instanceof Error ? err : new Error(String(err));
  logger.fatal(error, 'Startup failed.');
  setImmediate(() => {
    throw error;
  });
});
