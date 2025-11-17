/* eslint-disable */
import type { Response } from 'supertest';
import { expect } from 'vitest';

import type { ErrorPath } from '@/shared/constants/error-codes';
import ErrorCodes from '@/shared/constants/error-codes';
import type {
  ApiResponse,
  SuccessPath,
} from '@/shared/constants/success-codes';
import successCodes from '@/shared/constants/success-codes';
import {
  ProfileFetchedResponseDataType,
  ProfileUpdateResponseDataType,
  AvatarUploadUrlResponseDataType,
  AvatarUploadConfirmedResponseDataType,
  InitiateResponseDataType,
  SetupCompleteResponseDataType,
  HealthResponseDataType,
  CheckoutUrlResponseDataType,
  RegisterResponseDataType,
  LoginTfaResponseDataType,
  LoginResponseDataType,
  TfaVerifiedResponseDataType,
  SessionRefreshedResponseDataType,
  CsrfGenerateResponseDataType,
  ListSessionsResponseDataType,
  ListUsersResponseDataType,
} from '@/modules/types/response.type';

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
  'S-AUTH.REGISTER': RegisterResponseDataType;
  'S-AUTH.LOGIN_SUCCESS': LoginResponseDataType;
  'S-AUTH.LOGIN_TFA_REQUIRED': LoginTfaResponseDataType;
  'S-AUTH.TFA_VERIFIED': TfaVerifiedResponseDataType;
  'S-AUTH.SESSION_REFRESHED': SessionRefreshedResponseDataType;
  'S-AUTH.CSRF_TOKEN_GENERATED': CsrfGenerateResponseDataType;
  'S-AUTH.SESSIONS_LISTED': ListSessionsResponseDataType;

  // Admin
  'S-ADMIN.USERS_LISTED': ListUsersResponseDataType;

  // Billing
  'S-BILLING.CHECKOUT_SESSION_CREATED': CheckoutUrlResponseDataType;

  // Health
  'S-HEALTH.CHECK_SUCCESS': HealthResponseDataType;

  // TFA
  'S-TFA.SETUP_INITIATED': InitiateResponseDataType;
  'S-TFA.SETUP_COMPLETED': SetupCompleteResponseDataType;

  // Users
  'S-USERS.PROFILE_FETCHED': ProfileFetchedResponseDataType;
  'S-USERS.PROFILE_UPDATED': ProfileUpdateResponseDataType;
  'S-USERS.AVATAR_UPLOAD_URL_GENERATED': AvatarUploadUrlResponseDataType;
  'S-USERS.AVATAR_UPLOAD_CONFIRMED': AvatarUploadConfirmedResponseDataType;
};

type ResponseOptions = Record<string, unknown>;

type RequiredParams<T extends keyof SuccessMap> = SuccessMap[T] extends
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
