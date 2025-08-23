interface AppErrorOptions {
  message: string;
  statusCode: number;
  isOperational?: boolean;
  originalError?: Error;
  isUnExpectedError?: boolean;
  code?: string;
  operation?: string;
}

type AppErrorConstructorArgs =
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
      if (this.isOperational && options.operation)
        this.operation = options.operation;
    } else {
      const [
        message,
        statusCode,
        isOperational = true,
        originalError,
        isUnExpectedError = false,
        code,
        operation,
      ] = args as [
        string,
        number,
        boolean?,
        Error?,
        boolean?,
        string?,
        string?,
      ];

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
