/* eslint-disable */

import type {
  ApiResponse,
  SuccessPath,
} from '@/shared/constants/success-codes';
import successCodes from '@/shared/constants/success-codes';
import type { ErrorPath } from '@/shared/constants/error-codes';
import ErrorCodes from '@/shared/constants/error-codes';
import { expect } from 'vitest';
import type { Response } from 'supertest';
import type {
  CsrfGenerateResponseData,
  ListSessionsResponseData,
  LoginResponseData,
  LoginTfaResponseData,
  RegisterResponseData,
  SessionRefreshedResponseData,
  TfaVerifiedResponseData,
} from '@/modules/auth/auth.types';
import { ListUsersResponseData } from '@/modules/admin/admin.types';
import { CheckoutUrlResponseData } from '@/modules/billing/billing.types';
import { HealthResponseData } from '@/modules/health/health.types';
import {
  InitiateResponseData,
  SetupCompleteResponseData,
} from '@/modules/tfa/tfa.types';
import {
  AvatarUploadConfirmedResponseData,
  AvatarUploadUrlResponseData,
  ProfileFetchedResponseData,
  ProfileUpdateResponseData,
} from '@/modules/users/user.types';

const stripSuccessPrefix = (val: string) =>
  val.startsWith('S-') ? val.slice(2) : val;

const successCodeParse = (val: SuccessPath): ApiResponse => {
  const parts = val.split('.') as [string, string];
  const [category, action] = parts;
  const categoryObj =
    successCodes[category.replace(/^S-/, '') as keyof typeof successCodes];
  const successCode = categoryObj?.[
    action as keyof typeof categoryObj
  ] as ApiResponse;
  return successCode;
};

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

const isSuccessPath = (val: SuccessPath | ErrorPath): val is SuccessPath => {
  if (!val.startsWith('S-')) return false;
  const [category, action] = stripSuccessPrefix(val).split('.') as [
    string,
    string,
  ];
  const categoryObj = (successCodes as any)[category];
  return !!categoryObj && action in categoryObj;
};

const validateResponse = (type: SuccessPath | ErrorPath, res: Response) => {
  const _type = isSuccessPath(type)
    ? successCodeParse(type)
    : errorCodeParse(type as ErrorPath);

  expect(res.body).toBeDefined();
  expect(res.body.code).toBe(_type.code);
  expect(res.body.message).toBe(_type.message);
  expect(res.statusCode).toBe(_type.statusCode);
};
export default validateResponse;
