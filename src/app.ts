import 'reflect-metadata';
import '@/config/passport';

import cookieParser from 'cookie-parser';
import cors from 'cors';
import type { NextFunction, Request, Response } from 'express';
import express from 'express';
import helmet from 'helmet';
import passport from 'passport';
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
import ErrorCodes from '@/shared/constants/error-codes';
import { csrfProtection } from '@/shared/middleware/csrf.middleware';
import errorMiddleware from '@/shared/middleware/error.middleware';
import notFound from '@/shared/middleware/not-found.middleware';
import rateLimiterMiddleware from '@/shared/middleware/rate-limit.middleware';
import timeoutMiddleware from '@/shared/middleware/timeout.middleware';
import AppError from '@/shared/utils/api-error';

const origin = env.CORS_ORIGIN || 'http://localhost:3000';
if (!env.CORS_ORIGIN) {
  logger.warn('CORS_ORIGIN is not set. Defaulting to http://localhost:3000');
}

const app = express();
const getBillingController = container.resolve(BillingController);
app.set('trust proxy', 1);

app.use(metricsMiddleware);
app.use(httpLogger);
app.use(cookieParser());
app.use(csrfProtection);
app.disable('x-powered-by');
app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", 'data:'],
        styleSrc: ["'self'", "'unsafe-inline'"],
        scriptSrc: ["'self'"],
      },
    },
    frameguard: {
      action: 'deny',
    },
    hsts: true,
  })
);
app.use(cors({ origin, credentials: true }));
app.use(passport.initialize());
app.use(timeoutMiddleware());

app.post(
  `${env.DEFAULT_BASE_PATH}/billing/stripe`,
  express.raw({ type: 'application/json' }),
  getBillingController.handleStripeWebhook.bind(getBillingController)
);

app.use(express.json());

app.use(
  (
    err: Error & { status?: number; body?: string },
    req: Request,
    res: Response,
    next: NextFunction
  ) => {
    if (
      err instanceof SyntaxError &&
      err.status === 400 &&
      'body' in err &&
      err.message.includes('JSON')
    ) {
      const appError = new AppError({
        message: 'Invalid JSON format',
        statusCode: ErrorCodes.GENERAL.BAD_REQUEST.statusCode,
        code: ErrorCodes.GENERAL.BAD_REQUEST.code,
        isOperational: true,
      });
      return next(appError);
    }
    next(err);
  }
);

app.use(express.urlencoded({ extended: true }));

app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openApiSpecification));

// -----------------------------
// API Versioning: v1
// -----------------------------
const apiV1Router = express.Router();

apiV1Router.use(rateLimiterMiddleware('global'));
apiV1Router.use('/', healthRouter);
apiV1Router.use('/auth', authRouter);
apiV1Router.use('/users', userRouter);
apiV1Router.use('/account', accountRouter);
apiV1Router.use('/tfa', tfaRouter);
apiV1Router.use('/admin', adminRouter);
apiV1Router.use('/billing', billingRouter);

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
