import '@/config/env';
import app from '@/app';
import { logger } from './lib/logger';
import { type Server } from 'http';
import readline from 'readline';

const GRACEFUL_SHUTDOWN_TIMEOUT = 15000;

const cleanupAndExit = async () => {
  logger.info('Shutting down database...');
  // Example Database Closing:
  await new Promise((res) => setTimeout(res, 2500));
  logger.info('Database closed');
  process.exit(0);
};

const main = () => {
  let server: Server;

  server = app.listen(process.env.PORT, () => {
    logger.info(`Server is running on http://localhost:${process.env.PORT}`);
    logger.info(`Environment: ${process.env.NODE_ENV}`);
  });

  readline.emitKeypressEvents(process.stdin);
  if (process.stdin.isTTY) process.stdin.setRawMode(true);

  process.stdin.on('keypress', (str, key) => {
    if (key.sequence === '\u0003') {
      shutdown();
    }
  });

  const shutdown = () => {
    logger.warn(`Received signal. Shutting down gracefully...`);

    server.close(async () => {
      logger.info('Server closed. All connections terminated.');
      await cleanupAndExit();
      process.exit(0);
    });

    setTimeout(() => {
      logger.error(
        'Could not close connections in time, forcefully shutting down.'
      );
      process.exit(1);
    }, GRACEFUL_SHUTDOWN_TIMEOUT);
  };
};

main();
