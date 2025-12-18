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
    if (
      args.length === 1 &&
      typeof args[0] === 'string' &&
      args[0].startsWith('E-')
    ) {
      const errorPath = args[0] as CodePath;
      const error = parseCode(errorPath);

      super(error.message);
      this.statusCode = error.statusCode;
      this.isOperational = true;
      this.code = error.code;
      this.isUnExpectedError = false;
      this.originalError = undefined;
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

      super(error.message);
      this.statusCode = error.statusCode;
      this.isOperational = options.isOperational ?? true;
      this.code = error.code;
      this.originalError = options.originalError;
      this.isUnExpectedError = false;
    } else if (
      args.length >= 1 &&
      args.length <= 3 &&
      typeof args[0] === 'string' &&
      args[0].startsWith('E-')
    ) {
      const errorPath = args[0] as CodePath;
      const isOperational = typeof args[1] === 'boolean' ? args[1] : true;
      const originalError = args[2] instanceof Error ? args[2] : undefined;
      const error = parseCode(errorPath);

      super(error.message);
      this.statusCode = error.statusCode;
      this.isOperational = isOperational;
      this.code = error.code;
      this.originalError = originalError;
      this.isUnExpectedError = false;
    } else if (
      args.length === 1 &&
      typeof args[0] === 'object' &&
      !Array.isArray(args[0])
    ) {
      const options = args[0];
      super(options.message);
      this.statusCode = options.statusCode;
      this.isOperational = options.isOperational ?? true;
      this.originalError = options.originalError;
      this.isUnExpectedError = options.isUnExpectedError ?? false;
      if (this.isOperational && options.code) this.code = options.code;
      if (this.isOperational && options.operation)
        this.operation = options.operation;
    } else {
      const message = args[0] as string;
      const statusCode = args[1] as number;
      const isOperational = typeof args[2] === 'boolean' ? args[2] : true;
      const originalError = args[3] instanceof Error ? args[3] : undefined;
      const isUnExpectedError = typeof args[4] === 'boolean' ? args[4] : false;
      const code = typeof args[5] === 'string' ? args[5] : undefined;
      const operation = typeof args[6] === 'string' ? args[6] : undefined;

      super(message);
      this.statusCode = statusCode;
      this.isOperational = isOperational;
      this.originalError = originalError;
      this.isUnExpectedError = isUnExpectedError;
      if (this.isOperational && code) this.code = code;
      if (this.isOperational && operation) this.operation = operation;
    }

    Error.captureStackTrace(this, this.constructor);
  }
}

export default AppError;
