import type { ErrorPath } from '@/shared/constants/error-codes';
import AppError from '@/shared/utils/api-error';
import { parseCode } from '@/shared/utils/code-parser.util';

abstract class BaseService {
  protected constructor() {}

  protected error(type: ErrorPath, isOperational: boolean = true): never {
    const error = parseCode(type);

    throw new AppError({
      message: error.message,
      statusCode: error.statusCode,
      isOperational,
      code: error.code,
    });
  }
}

export { BaseService };
