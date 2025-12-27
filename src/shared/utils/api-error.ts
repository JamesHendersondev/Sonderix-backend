import type { ErrorPath } from '@/shared/constants/error-codes';
import type { CodePath } from '@/shared/utils/code-parser.util';
import { parseCode } from '@/shared/utils/code-parser.util';

interface AppErrorOptions {
  message: string;
  statusCode: number;
  isOperational?: boolean;
  originalError?: Error;
  isUnExpectedError?: boolean;
  code?: string;
  operation?: string;
}

interface ErrorPathOptions {
  isOperational?: boolean;
  originalError?: Error;
}

type AppErrorConstructorArgs =
  | [ErrorPath, ErrorPathOptions?]
  | [ErrorPath, boolean?, Error?]
  | [AppErrorOptions]
  | [string, number, boolean?, Error?, boolean?, string?, string?];

class AppError extends Error {
  statusCode: number;
  isOperational: boolean;
  originalError?: Error;
  isUnExpectedError?: boolean;
  code?: string;
  operation?: string;

  constructor(...args: AppErrorConstructorArgs) {
    let message: string;
    let statusCode: number;
    let isOperational = true;
    let originalError: Error | undefined;
    let isUnExpectedError = false;
    let code: string | undefined;
    let operation: string | undefined;

    if (
      args.length === 1 &&
      typeof args[0] === 'string' &&
      args[0].startsWith('E-')
    ) {
      const errorPath = args[0] as CodePath;
      const error = parseCode(errorPath);
      message = error.message;
      statusCode = error.statusCode;
      code = error.code;
    } else if (
      args.length === 2 &&
      typeof args[0] === 'string' &&
      args[0].startsWith('E-') &&
      typeof args[1] === 'object' &&
      !Array.isArray(args[1]) &&
      !(args[1] instanceof Error)
    ) {
      const errorPath = args[0] as CodePath;
      const options = args[1];
      const error = parseCode(errorPath);
      message = error.message;
      statusCode = error.statusCode;
      isOperational = options.isOperational ?? true;
      code = error.code;
      originalError = options.originalError;
    } else if (
      args.length >= 1 &&
      args.length <= 3 &&
      typeof args[0] === 'string' &&
      args[0].startsWith('E-')
    ) {
      const errorPath = args[0] as CodePath;
      const error = parseCode(errorPath);
      message = error.message;
      statusCode = error.statusCode;
      isOperational = typeof args[1] === 'boolean' ? args[1] : true;
      originalError = args[2] instanceof Error ? args[2] : undefined;
      code = error.code;
    } else if (
      args.length === 1 &&
      typeof args[0] === 'object' &&
      !Array.isArray(args[0])
    ) {
      const options = args[0];
      message = options.message;
      statusCode = options.statusCode;
      isOperational = options.isOperational ?? true;
      originalError = options.originalError;
      isUnExpectedError = options.isUnExpectedError ?? false;
      code = options.code;
      operation = options.operation;
    } else {
      message = args[0] as string;
      statusCode = args[1] as number;
      isOperational = typeof args[2] === 'boolean' ? args[2] : true;
      originalError = args[3] instanceof Error ? args[3] : undefined;
      isUnExpectedError = typeof args[4] === 'boolean' ? args[4] : false;
      code = typeof args[5] === 'string' ? args[5] : undefined;
      operation = typeof args[6] === 'string' ? args[6] : undefined;
    }

    super(message);
    // Explicitly set prototype to ensure instanceof checks work correctly
    // when targeting ES5 or when classes are transpiled.
    Object.setPrototypeOf(this, AppError.prototype);

    this.statusCode = statusCode;
    this.isOperational = isOperational;
    this.originalError = originalError;
    this.isUnExpectedError = isUnExpectedError;
    if (code) this.code = code;
    if (operation) this.operation = operation;

    Error.captureStackTrace(this, this.constructor);
  }
}

export default AppError;
