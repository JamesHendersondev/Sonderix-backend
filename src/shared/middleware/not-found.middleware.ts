import type { NextFunction, Request, Response } from 'express';

import AppError from '@/shared/utils/api-error';

const notFound = (req: Request, res: Response, next: NextFunction) => {
  next(
    new AppError({
      message: `Route ${req.originalUrl} not found`,
      code: 'NOT_FOUND',
      statusCode: 404,
      isOperational: true,
    })
  );
};

export default notFound;
