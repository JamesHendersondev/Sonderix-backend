import 'reflect-metadata';
import '@/container';

import cookieParser from 'cookie-parser';
import cors from 'cors';
import type { Request, Response } from 'express';
import express from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { container } from 'tsyringe';

import { env } from '@/config/env';
import { httpLogger, logger } from '@/lib/logger';
import { metricsMiddleware, registry } from '@/lib/metrics';
import { openApiSpecification } from '@/lib/openapi';
import accountRouter from '@/modules/account/account.routes';
import adminRouter from '@/modules/admin/admin.routes';
import authRouter from '@/modules/auth/auth.routes';
import { BillingController } from '@/modules/billing/billing.controller';
import billingRouter from '@/modules/billing/billing.routes';
import healthRouter from '@/modules/health/health.routes';
import tfaRouter from '@/modules/tfa/tfa.routes';
import userRouter from '@/modules/users/users.routes';
import { csrfProtection } from '@/shared/middleware/csrf.middleware';
import errorMiddleware from '@/shared/middleware/error.middleware';
import notFound from '@/shared/middleware/not-found.middleware';
import rateLimiterMiddleware from '@/shared/middleware/rate-limit.middleware';

const origin = env.CORS_ORIGIN || 'http://localhost:3000/';
if (!env.CORS_ORIGIN) {
  logger.warn('CORS_ORIGIN is not set. Defaulting to http://localhost:3000/');
}

const app = express();
const getBillingController = () => container.resolve(BillingController);
app.set('trust proxy', 1);

app.use(metricsMiddleware);
app.use(httpLogger);
app.use(cookieParser());
app.use(csrfProtection);
app.use(helmet());
app.use(cors({ origin, credentials: true }));

app.post(
  `${env.DEFAULT_BASE_PATH}/billing/stripe`,
  express.raw({ type: 'application/json' }),
  (req, res, next) => getBillingController().handleStripeWebhook(req, res, next)
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openApiSpecification));

// -----------------------------
// API Versioning: v1
// -----------------------------
const apiV1Router = express.Router();

apiV1Router.use('/', healthRouter);
apiV1Router.use('/auth', rateLimiterMiddleware('authLimiter'), authRouter);
apiV1Router.use('/users', rateLimiterMiddleware('apiLimiter'), userRouter);
apiV1Router.use('/account', rateLimiterMiddleware('apiLimiter'), accountRouter);
apiV1Router.use('/tfa', rateLimiterMiddleware('apiLimiter'), tfaRouter);
apiV1Router.use('/admin', rateLimiterMiddleware('apiLimiter'), adminRouter);
apiV1Router.use('/billing', rateLimiterMiddleware('apiLimiter'), billingRouter);

// Mount the versioned API router onto the main app
app.use(env.DEFAULT_BASE_PATH, apiV1Router);

app.get('/metrics', async (_req: Request, res: Response) => {
  try {
    res.setHeader('Content-Type', registry.contentType);
    res.send(await registry.metrics());
  } catch (error) {
    logger.error({ error }, 'Failed to collect metrics snapshot');
    res.status(503).send('Metrics temporarily unavailable');
  }
});

app.get('/', (req: Request, res: Response) => {
  res.send('Hello World');
});

app.use(notFound);
app.use(errorMiddleware);
export default app;
