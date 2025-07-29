import '@/config/env';
import app from '@/app';
import { logger } from './lib/logger';

app.listen(process.env.PORT, () => {
  logger.info(`Server is running on http://localhost:${process.env.PORT}`);
  logger.info(`Environment: ${process.env.NODE_ENV}`);
});
