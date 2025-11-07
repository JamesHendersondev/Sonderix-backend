import app from '@/app';
import '@/config/env';
import { env } from '@/config/env';
import { logger } from '@/lib/logger';
import initialization from '@/utils/initialization';
import terminateAlert, { shutdown } from '@/utils/shutdown';
import { type Server } from 'http';

const main = async () => {
  try {
    // Run initialization checks
    await initialization();

    // Start the server after successful initialization
    const server: Server = app.listen(env.PORT, () => {
      console.log(`Server is running on http://localhost:${env.PORT}`);
      console.log(`Environment: ${env.NODE_ENV}`);
    });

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
  } catch (error) {
    logger.fatal(error, 'Initialization failed. Server will not start.');
    process.exit(1);
  }
};

main().catch((err) => {
  logger.error(err);
});
