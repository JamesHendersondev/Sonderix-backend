import type { NextFunction, Request, Response } from 'express';
import type { ParsedQs } from 'qs';
import type { ZodObject } from 'zod';
import { ZodError } from 'zod';

import ErrorCodes from '@/shared/constants/error-codes';
import AppError from '@/shared/utils/api-error';

const validate = (schema: ZodObject) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const validated = (await schema.parseAsync({
        body: req.body as unknown,
        query: req.query,
        params: req.params,
        headers: req.headers,
      })) as {
        body?: unknown;
        query?: ParsedQs;
        params?: Record<string, string>;
        headers?: Record<string, string | string[] | undefined>;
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
            statusCode: ErrorCodes.VALIDATION.VALIDATION_ERROR.statusCode,
            isOperational: true,
            isUnExpectedError: false,
            code: ErrorCodes.VALIDATION.VALIDATION_ERROR.code,
          })
        );
      }

      return next(error);
    }
  };
};

export default validate;
