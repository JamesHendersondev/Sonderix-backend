import { context, trace } from '@opentelemetry/api';
import { randomUUID } from 'crypto';
import type { Request, Response } from 'express';
import pino, { type LoggerOptions } from 'pino';
import pinoHttp from 'pino-http';

import { env } from '@/config/env';

const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.body.password',
  'req.body.currentPassword',
  'req.body.newPassword',
  'req.body.token',
  'req.body.refreshToken',
  'req.body.accessToken',
  'req.body.totp',
  'req.body.recoveryCode',
  'req.body.manualEntryCode',
  'req.body.challengeToken',
];

const options: LoggerOptions = {
  level: env.LOG_LEVEL || 'info',
  redact: {
    paths: REDACT_PATHS,
    censor: '[REDACTED]',
  },
};

if (env.NODE_ENV === 'development' || env.NODE_ENV === 'test') {
  options.transport = {
    target: 'pino-pretty',
    options: {
      colorize: true,
      translateTime: 'SYS:HH:MM:ss',
      ignore: 'pid,hostname',
    },
  };
}

const logger = pino(options);

const httpLogger = pinoHttp({
  logger,
  genReqId: (req: Request) => {
    if (req.id) return req.id;
    if (req.headers['x-request-id']) return req.headers['x-request-id'];
    return randomUUID();
  },
  serializers: {
    req: (req: Request) => ({
      id: req.id,
      method: req.method,
      url: req.url,
      body: req.body as unknown,
    }),
    res: (res: Response) => ({
      statusCode: res.statusCode,
    }),
  },
  wrapSerializers: true,
  customLogLevel: (req, res, err) => {
    if (res.statusCode >= 400 && res.statusCode < 500) {
      return 'warn';
    }
    if (res.statusCode >= 500 || err) {
      return 'error';
    }
    return 'info';
  },
  customProps: () => {
    const span = trace.getSpan(context.active());
    if (!span) return {};

    const { traceId, spanId } = span.spanContext();
    return {
      traceId,
      spanId,
    };
  },
});

export { httpLogger, logger };
