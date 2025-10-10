import '@/config/env';
import app from '@/app';
import { logger } from '@/lib/logger';
import { type Server } from 'http';
import terminateAlert, { shutdown } from '@/utils/shutdown';
import { env } from '@/config/env';
import pingDb from './utils/pingDB';
import { clearCache } from './utils/redisUtil';

const main = async () => {
  await pingDb();
  await clearCache();

  const server: Server = app.listen(env.PORT, () => {
    logger.info(`Server is running on http://localhost:${env.PORT}`);
    logger.info(`Environment: ${env.NODE_ENV}`);
  });

  process.on('unhandledRejection', (reason: unknown) => {
    const error = reason instanceof Error ? reason : new Error(String(reason));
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
};

main();
