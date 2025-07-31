import '@/config/env';
import app from '@/app';
import { logger } from './lib/logger';
import { type Server } from 'http';

const GRACEFUL_SHUTDOWN_TIMEOUT = 15000;

const main = () => {
  let server: Server;

  server = app.listen(process.env.PORT, () => {
    logger.info(`Server is running on http://localhost:${process.env.PORT}`);
    logger.info(`Environment: ${process.env.NODE_ENV}`);
  });

  const shutdown = (signal: string) => {
    logger.warn(`Received ${signal}. Shutting down gracefully...`);

    server.close(async () => {
      logger.info('Server closed. All connections terminated.');
      // Example Database Closing:
      await new Promise((res) => setTimeout(res, 2500));
      process.exit(0);
    });

    setTimeout(() => {
      logger.error(
        'Could not close connections in time, forcefully shutting down.'
      );
      process.exit(1);
    }, GRACEFUL_SHUTDOWN_TIMEOUT);
  };

  const signals: NodeJS.Signals[] = ['SIGINT', 'SIGTERM'];

  for (const signal of signals) {
    process.on(signal, () => shutdown(signal));
  }
};

main();
