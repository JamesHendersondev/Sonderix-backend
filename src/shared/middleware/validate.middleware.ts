import { Request, Response, NextFunction } from 'express';
import { ZodError, ZodObject } from 'zod';
import { ParsedQs } from 'qs';
import AppError from '@/shared/utils/api-error';

const validate = (schema: ZodObject) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const hasData =
        (req.body && Object.keys(req.body).length > 0) ||
        (req.query && Object.keys(req.query).length > 0) ||
        (req.params && Object.keys(req.params).length > 0);

      if (!hasData) {
        return next(
          new AppError({
            message: 'No data provided for validation',
            code: 'VALIDATION_ERROR',
            statusCode: 400,
            isOperational: true,
            isUnExpectedError: false,
          })
        );
      }

      const validated = (await schema.parseAsync({
        body: req.body,
        query: req.query,
        params: req.params,
      })) as {
        body?: unknown;
        query?: ParsedQs;
        params?: Record<string, string>;
      };

      if (validated.body !== undefined) {
        req.body = validated.body as Record<string, unknown>;
      }

      if (validated.query !== undefined) {
        Object.assign(req.query, validated.query);
      }

      if (validated.params !== undefined) {
        req.params = validated.params;
      }

      return next();
    } catch (error) {
      if (error instanceof ZodError) {
        const message = error.issues.map((issue) => issue.message).join(', ');
        return next(
          new AppError({
            message: 'Validation error: ' + message,
            statusCode: 400,
            isOperational: true,
            isUnExpectedError: false,
            code: 'VALIDATION_ERROR',
          })
        );
      }

      return next(error);
    }
  };
};

export default validate;
