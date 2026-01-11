import { randomUUID } from 'crypto';
import type { Request, Response } from 'express';
import pino, { type LoggerOptions } from 'pino';
import pinoHttp from 'pino-http';

import { env } from '@/config/env';

const options: LoggerOptions = {
  level: env.LOG_LEVEL || 'info',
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
});

export { httpLogger, logger };
