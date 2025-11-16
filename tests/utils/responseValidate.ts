/* eslint-disable */

import type { Response } from 'express';

import { env } from '@/config/env';
import type {
  ApiResponse,
  SuccessPath,
} from '@/shared/constants/success-codes';
import successCodes from '@/shared/constants/success-codes';
import type { ErrorPath } from '@/shared/constants/error-codes';
import ErrorCodes from '@/shared/constants/error-codes';

const successCodeParse = (val: SuccessPath): ApiResponse => {
  const parts = val.split('.') as [string, string];
  const [category, action] = parts;
  const categoryObj = successCodes[category as keyof typeof successCodes];
  const successCode = categoryObj?.[
    action as keyof typeof categoryObj
  ] as ApiResponse;
  return successCode;
};

const errorCodeParse = (val: ErrorPath): ApiResponse => {
  const parts = val.split('.') as [string, string];
  const [category, action] = parts;
  const categoryObj = ErrorCodes[category as keyof typeof ErrorCodes];
  const ErrorCode = categoryObj?.[
    action as keyof typeof categoryObj
  ] as ApiResponse;
  return ErrorCode;
};

const isSuccessPath = (val: SuccessPath | ErrorPath): val is SuccessPath => {
  const [category, action] = val.split('.') as [string, string];
  const categoryObj = (successCodes as any)[category];
  return !!categoryObj && typeof categoryObj[action] !== 'undefined';
};

const validateResponse = (type: SuccessPath | ErrorPath) => {
  const parsedVal = isSuccessPath(type)
    ? successCodeParse(type)
    : errorCodeParse(type as ErrorPath);
};

export default validateResponse;
