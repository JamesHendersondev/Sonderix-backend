import '@/config/env';
import app from '@/app';
import { logger } from '@/lib/logger';
import { type Server } from 'http';
import terminateAlert from '@/utils/shutdown';

const main = () => {
  const server: Server = app.listen(process.env.PORT, () => {
    logger.info(`Server is running on http://localhost:${process.env.PORT}`);
    logger.info(`Environment: ${process.env.NODE_ENV}`);
  });

  if (process.env.NODE_ENV === 'production') {
    terminateAlert(server);
  }
};

main();
