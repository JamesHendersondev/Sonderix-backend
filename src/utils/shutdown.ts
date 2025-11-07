import { env } from '@/config/env';
import { logger } from '@/lib/logger';
import { Server } from 'http';
import readline from 'readline';

const GRACEFUL_SHUTDOWN_TIMEOUT =
  Number(env.GRACEFUL_SHUTDOWN_TIMEOUT) || 15000;

const cleanupAndExit = async () => {
  logger.info('Shutting down database...');
  // Example Database Closing:
  await new Promise((res) => setTimeout(res, 2500));
  logger.info('Database closed');
  process.exit(0);
};

export const shutdown = (server: Server) => {
  logger.warn(`Received signal. Shutting down gracefully...`);

  server.close(() => {
    logger.info('Server closed. All connections terminated.');
    cleanupAndExit()
      .then(() => {
        process.exit(0);
      })
      .catch((err) => {
        logger.error('Error during cleanup:', err);
        process.exit(1);
      });
  });

  setTimeout(() => {
    logger.error(
      'Could not close connections in time, forcefully shutting down.'
    );
    process.exit(1);
  }, GRACEFUL_SHUTDOWN_TIMEOUT);
};

const terminateAlert = (server: Server) => {
  readline.emitKeypressEvents(process.stdin);
  if (process.stdin.isTTY) process.stdin.setRawMode(true);

  process.stdin.on('keypress', (str, key) => {
    if (key.sequence === '\u0003') {
      shutdown(server);
    }
  });
};

export default terminateAlert;
