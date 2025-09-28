import '@/config/env';
import app from '@/app';
import { logger } from '@/lib/logger';
import { type Server } from 'http';
import terminateAlert from '@/utils/shutdown';
import { env } from '@/config/env';
import pingDb from './utils/pingDB';

const main = async () => {
  await pingDb();

  const server: Server = app.listen(env.PORT, () => {
    logger.info(`Server is running on http://localhost:${env.PORT}`);
    logger.info(`Environment: ${env.NODE_ENV}`);
  });

  if (env.NODE_ENV === 'production') {
    terminateAlert(server);
  }
};

main();
