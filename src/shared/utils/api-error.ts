interface AppErrorOptions {
  message: string;
  statusCode: number;
  isOperational?: boolean;
  originalError?: Error;
  isUnExpectedError?: boolean;
  code?: string;
}

type AppErrorConstructorArgs =
  | [AppErrorOptions]
  | [string, number, boolean?, Error?, boolean?, string?];

class AppError extends Error {
  statusCode: number;
  isOperational: boolean;
  originalError?: Error;
  isUnExpectedError?: boolean;
  code?: string;

  constructor(...args: AppErrorConstructorArgs) {
    if (
      args.length === 1 &&
      typeof args[0] === 'object' &&
      !Array.isArray(args[0])
    ) {
      const options = args[0] as AppErrorOptions;
      super(options.message);
      this.statusCode = options.statusCode;
      this.isOperational = options.isOperational ?? true;
      this.originalError = options.originalError;
      this.isUnExpectedError = options.isUnExpectedError ?? false;
      if (this.isOperational && options.code) this.code = options.code;
    } else {
      const [
        message,
        statusCode,
        isOperational = true,
        originalError,
        isUnExpectedError = false,
        code,
      ] = args as [string, number, boolean?, Error?, boolean?, string?];

      super(message);
      this.statusCode = statusCode;
      this.isOperational = isOperational;
      this.originalError = originalError;
      this.isUnExpectedError = isUnExpectedError;
      if (this.isOperational && code) this.code = code;
    }

    Error.captureStackTrace(this, this.constructor);
  }
}

export default AppError;
