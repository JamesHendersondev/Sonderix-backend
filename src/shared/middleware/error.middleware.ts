import { Request, Response, NextFunction } from 'express';
import { format } from 'date-fns';
import AppError from '@/shared/utils/api-error';
import applicationConfig from '@/config/applicationConfig';
import { logger } from '@/lib/logger';
import ErrorCodes from '../constants/error-codes';

interface ErrorDetails {
  name: string;
  message: string;
  cause: string | null;
  statusCode?: number;
  isOperational?: boolean;
  isUnExpectedError?: boolean;
  isAppError: boolean;
  originalError: ErrorDetails | string;
  code?: string;
  stack?: string;
  timestamp?: string;
  operation?: string;
  request?: {
    url: string;
    method: string;
  };
}

const formatDateTime = () => {
  try {
    const date = new Date();
    return format(date, 'yyyy-MM-dd hh:mm:ss aa');
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    } else if (error instanceof Error) {
      throw new AppError(
        'An error occurred while formatting date and time in the utility function',
        ErrorCodes.GENERAL.UNEXPECTED_ERROR.statusCode,
        false,
        error,
        true,
        ErrorCodes.GENERAL.INTERNAL_SERVER_ERROR.code
      );
    }
    throw new Error(`An unexpected An unexpected error occurred: ${error}`);
  }
};

const formatError = (error: Error | AppError, req?: Request): ErrorDetails => {
  const errorDetails: ErrorDetails = {
    name: error.name,
    message: error.message,
    cause: typeof error.cause === 'string' ? error.cause : 'N/A',
    isAppError: false,
    originalError: 'N/A',
    code: 'N/A',
    stack: error.stack,
    timestamp: formatDateTime(),
  };

  if (req) {
    errorDetails.request = {
      url: req.url,
      method: req.method,
    };
  }

  if (error instanceof AppError) {
    errorDetails.statusCode = error.statusCode;
    errorDetails.isOperational = error.isOperational;
    errorDetails.isUnExpectedError = error.isUnExpectedError;
    errorDetails.isAppError = true;
    errorDetails.originalError = error.originalError
      ? formatError(error.originalError)
      : 'N/A';
    errorDetails.code = error.code ? error.code : 'N/A';
  }

  return errorDetails;
};

// // Use this If you want Upload the error To database.
// const controlError = async (
//   error: ErrorDetails | string,
//   risk: string,
//   type: string
// ) => {
//   const errorMessage = typeof error === 'string' ? error : error.message;
//   const errorDetails = typeof error === 'string' ? '{}' : JSON.stringify(error);
//   // Upload to Database If you Want in here.
// };

const handleError = async (
  error: Error,
  req?: Request
): Promise<{ message: string; status: number; code: string }> => {
  try {
    const formattedError = formatError(error, req);
    if (applicationConfig.errorConsoleLog) {
      logger.error(formattedError);
    }
    if (error instanceof AppError) {
      // if (!error.isOperational) {
      //   await controlError(formattedError, 'High', 'Non Operational');
      // }
      return {
        message: error.isOperational
          ? error.message
          : error.code === ErrorCodes.GENERAL.UNEXPECTED_ERROR.code
            ? 'an unexpected error has occurred'
            : 'An internal server error occurred.',
        status: error.isOperational
          ? error.statusCode || ErrorCodes.GENERAL.UNEXPECTED_ERROR.statusCode
          : ErrorCodes.GENERAL.UNEXPECTED_ERROR.statusCode,
        code:
          error.isOperational && error.code
            ? error.code
            : error.code === ErrorCodes.GENERAL.UNEXPECTED_ERROR.code
              ? ErrorCodes.GENERAL.UNEXPECTED_ERROR.code
              : ErrorCodes.GENERAL.INTERNAL_SERVER_ERROR.code,
      };
    }

    // // Uncomment this for Upload To Database
    //await controlError(formattedError, 'Low', 'Unexpected');
    return {
      message: ErrorCodes.GENERAL.UNEXPECTED_ERROR.message,
      status: ErrorCodes.GENERAL.UNEXPECTED_ERROR.statusCode,
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
    };
  } catch (err) {
    return {
      message: ErrorCodes.GENERAL.UNEXPECTED_ERROR.message,
      status: ErrorCodes.GENERAL.UNEXPECTED_ERROR.statusCode,
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
    };
  }
};

process.on('unhandledRejection', (reason: Error | never) => {
  // // Uncomment this for Upload To Database
  //const formattedError = formatError(reason);
  //controlError(formattedError, 'High', 'unhandledRejection');
  logger.fatal(
    reason,
    'FATAL: Unhandled Rejection. The application will now terminate.'
  );
  process.exit(1);
});

process.on('uncaughtException', (error: Error) => {
  // // Uncomment this for Upload To Database
  //const formattedError = formatError(error);
  //controlError(formattedError, 'High', 'uncaughtException');
  logger.fatal(
    error,
    'FATAL: Uncaught Exception. The application will now terminate.'
  );
  process.exit(1);
});

const errorMiddleware = async (
  err: Error,
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const { message, code, status } = await handleError(err, req);
  if (res.headersSent) {
    return;
  }
  res.status(status).json({ message, code });
};

export default errorMiddleware;
