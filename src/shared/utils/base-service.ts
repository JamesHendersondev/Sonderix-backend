import type { ErrorPath } from '@/shared/constants/error-codes';
import ErrorCodes from '@/shared/constants/error-codes';
import type { ApiResponse } from '@/shared/constants/success-codes';
import AppError from '@/shared/utils/api-error';

abstract class BaseService {
  protected constructor() {}

  protected error(type: ErrorPath, isOperational: boolean = true): never {
    const errorCodeParse = (val: ErrorPath): ApiResponse => {
      const parts = val.split('.') as [string, string];
      const [category, action] = parts;
      const categoryObj =
        ErrorCodes[category.replace(/^E-/, '') as keyof typeof ErrorCodes];
      const ErrorCode = categoryObj?.[
        action as keyof typeof categoryObj
      ] as ApiResponse;
      return ErrorCode;
    };

    const error = errorCodeParse(type);

    throw new AppError({
      message: error.message,
      statusCode: error.statusCode,
      isOperational: isOperational,
      code: error.code,
    });
  }
}

export { BaseService };
