import express, { Response, Request } from 'express';
import { httpLogger, logger } from '@/lib/logger';
import helmet from 'helmet';
import cors from 'cors';
import notFound from '@/shared/middleware/not-found.middleware';
import errorMiddleware from '@/shared/middleware/error.middleware';
import authRouter from '@/modules/auth/auth.routes';
import userRouter from '@/modules/users/users.routes';
import { env } from './config/env';

const origin = env.CORS_ORIGIN || 'http://localhost:3000/';
if (!env.CORS_ORIGIN) {
  logger.warn('CORS_ORIGIN is not set. Defaulting to http://localhost:3000/');
}

const app = express();

app.use(httpLogger);
app.use(helmet());
app.use(cors({ origin, credentials: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use('/', authRouter);
app.use('/', userRouter);

app.get('/', (req: Request, res: Response) => {
  res.send('Hello World');
});

app.use(notFound);
app.use(errorMiddleware);
export default app;
