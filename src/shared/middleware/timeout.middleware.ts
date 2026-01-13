import type { NextFunction, Request, Response } from 'express';

import ErrorCodes from '@/shared/constants/error-codes';
import AppError from '@/shared/utils/api-error';

const DEFAULT_TIMEOUT_MS = 20000;

const timeoutMiddleware = (timeoutDuration: number = DEFAULT_TIMEOUT_MS) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    let timeoutId: NodeJS.Timeout | null = null;
    let timeoutTriggered = false;

    const onTimeout = (): void => {
      timeoutTriggered = true;

      if (res.headersSent) {
        req.socket.destroy();
        return;
      }

      const error = new AppError({
        message: ErrorCodes.GENERAL.GATEWAY_TIMEOUT.message,
        statusCode: ErrorCodes.GENERAL.GATEWAY_TIMEOUT.statusCode,
        isOperational: true,
        isUnExpectedError: false,
        code: ErrorCodes.GENERAL.GATEWAY_TIMEOUT.code,
      });
      req.socket.destroy();

      next(error);
    };

    res.setTimeout(timeoutDuration, onTimeout);

    timeoutId = setTimeout(onTimeout, timeoutDuration);

    const cleanup = (): void => {
      if (timeoutId && !timeoutTriggered) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
    };

    res.on('finish', cleanup);

    res.on('close', cleanup);

    res.on('error', cleanup);

    next();
  };
};

export const timeout = timeoutMiddleware();

export { DEFAULT_TIMEOUT_MS };
