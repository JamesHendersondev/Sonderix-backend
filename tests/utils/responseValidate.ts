/* eslint-disable */
import type { Response } from 'supertest';
import { createZodSchema } from 'ts-to-zod';
import { expect } from 'vitest';
import { z } from 'zod';

import type {
  CsrfGenerateResponseData,
  ListSessionsResponseData,
  LoginResponseData,
  LoginTfaResponseData,
  RegisterResponseData,
  SessionRefreshedResponseData,
  TfaVerifiedResponseData,
} from '@/modules/auth/auth.types';
import type { CheckoutUrlResponseData } from '@/modules/billing/billing.types';
import type { HealthResponseData } from '@/modules/health/health.types';
import type {
  InitiateResponseData,
  SetupCompleteResponseData,
} from '@/modules/tfa/tfa.types';
import type {
  AvatarUploadConfirmedResponseData,
  AvatarUploadUrlResponseData,
  ProfileFetchedResponseData,
  ProfileUpdateResponseData,
} from '@/modules/users/user.types';
import type { ErrorPath } from '@/shared/constants/error-codes';
import ErrorCodes from '@/shared/constants/error-codes';
import type {
  ApiResponse,
  SuccessPath,
} from '@/shared/constants/success-codes';
import successCodes from '@/shared/constants/success-codes';
import { ListUsersResponseData } from '@/modules/admin/admin.types';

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
  const categoryObj = successCodes[category as keyof typeof successCodes];
  return !!categoryObj && action in categoryObj;
};

type SuccessMap = {
  // Auth
  'S-AUTH.REGISTER': RegisterResponseData;
  'S-AUTH.LOGIN_SUCCESS': LoginResponseData;
  'S-AUTH.LOGIN_TFA_REQUIRED': LoginTfaResponseData;
  'S-AUTH.TFA_VERIFIED': TfaVerifiedResponseData;
  'S-AUTH.SESSION_REFRESHED': SessionRefreshedResponseData;
  'S-AUTH.CSRF_TOKEN_GENERATED': CsrfGenerateResponseData;
  'S-AUTH.SESSIONS_LISTED': ListSessionsResponseData;

  // Admin
  'S-ADMIN.USERS_LISTED': ListUsersResponseData;

  // Billing
  'S-BILLING.CHECKOUT_SESSION_CREATED': CheckoutUrlResponseData;

  // Health
  'S-HEALTH.CHECK_SUCCESS': HealthResponseData;

  // TFA
  'S-TFA.SETUP_INITIATED': InitiateResponseData;
  'S-TFA.SETUP_COMPLETED': SetupCompleteResponseData;

  // Users
  'S-USERS.PROFILE_FETCHED': ProfileFetchedResponseData;
  'S-USERS.PROFILE_UPDATED': ProfileUpdateResponseData;
  'S-USERS.AVATAR_UPLOAD_URL_GENERATED': AvatarUploadUrlResponseData;
  'S-USERS.AVATAR_UPLOAD_CONFIRMED': AvatarUploadConfirmedResponseData;
};

type SuccessPath = keyof SuccessMap;
type ResponseOptions = Record<string, unknown>;

type RequiredParams<T extends SuccessPath> = SuccessMap[T] extends
  | void
  | undefined
  ? [route: T, options?: ResponseOptions]
  : [route: T, data: SuccessMap[T], options?: ResponseOptions];

const validateField = (type: SuccessPath) => {};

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
