import type { Response } from 'supertest';
import { expect } from 'vitest';
import type { ZodError, ZodObject } from 'zod';

import {
  AvatarUploadConfirmedResponseDataSchema,
  AvatarUploadUrlResponseDataSchema,
  CheckoutUrlResponseDataSchema,
  CsrfGenerateResponseDataSchema,
  HealthResponseDataSchema,
  InitiateResponseDataSchema,
  ListSessionsResponseDataSchema,
  ListUsersResponseDataSchema,
  LoginResponseDataSchema,
  LoginTfaResponseDataSchema,
  ProfileFetchedResponseDataSchema,
  ProfileUpdateResponseDataSchema,
  RegisterResponseDataSchema,
  SessionRefreshedResponseDataSchema,
  SetupCompleteResponseDataSchema,
  TfaVerifiedResponseDataSchema,
} from '@/modules/types/response.type';
import type { ErrorPath } from '@/shared/constants/error-codes';
import ErrorCodes from '@/shared/constants/error-codes';
import type {
  ApiResponse,
  SuccessPath,
} from '@/shared/constants/success-codes';
import successCodes from '@/shared/constants/success-codes';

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

const SuccessMap = {
  // Auth
  'S-AUTH.REGISTER': RegisterResponseDataSchema,
  'S-AUTH.LOGIN_SUCCESS': LoginResponseDataSchema,
  'S-AUTH.LOGIN_TFA_REQUIRED': LoginTfaResponseDataSchema,
  'S-AUTH.TFA_VERIFIED': TfaVerifiedResponseDataSchema,
  'S-AUTH.SESSION_REFRESHED': SessionRefreshedResponseDataSchema,
  'S-AUTH.CSRF_TOKEN_GENERATED': CsrfGenerateResponseDataSchema,
  'S-AUTH.SESSIONS_LISTED': ListSessionsResponseDataSchema,

  // Admin
  'S-ADMIN.USERS_LISTED': ListUsersResponseDataSchema,

  // Billing
  'S-BILLING.CHECKOUT_SESSION_CREATED': CheckoutUrlResponseDataSchema,

  // Health
  'S-HEALTH.CHECK_SUCCESS': HealthResponseDataSchema,

  // TFA
  'S-TFA.SETUP_INITIATED': InitiateResponseDataSchema,
  'S-TFA.SETUP_COMPLETED': SetupCompleteResponseDataSchema,

  // Users
  'S-USERS.PROFILE_FETCHED': ProfileFetchedResponseDataSchema,
  'S-USERS.PROFILE_UPDATED': ProfileUpdateResponseDataSchema,
  'S-USERS.AVATAR_UPLOAD_URL_GENERATED': AvatarUploadUrlResponseDataSchema,
  'S-USERS.AVATAR_UPLOAD_CONFIRMED': AvatarUploadConfirmedResponseDataSchema,
};

const validateField = (
  res: Response,
  schema: ZodObject<any, any>
): {
  success: boolean;
  issue: null | ZodError['issues'];
} => {
  const result = schema.safeParse(res.body.data);

  if (result.error) {
    return {
      issue: result.error.issues,
      success: false,
    };
  }
  return {
    issue: null,
    success: true,
  };
};

const validateResponse = (
  res: Response,
  type: SuccessPath | ErrorPath,
  ovr?: {
    code?: string;
    message?: string;
    statusCode?: string;
  }
) => {
  const _type = isSuccessPath(type)
    ? successCodeParse(type)
    : errorCodeParse(type as ErrorPath);

  expect(res.body).toBeDefined();
  expect(res.body.code).toBe(ovr && ovr.code ? ovr.code : _type.code);
  expect(res.body.message).toBe(
    ovr && ovr.message ? ovr.message : _type.message
  );
  expect(res.statusCode).toBe(
    ovr && ovr.statusCode ? ovr.statusCode : _type.statusCode
  );

  // Check Some Test that are has Additional Field mean any Kind of data send from the Endpoint

  const isIncludeData: ZodObject<any, any> | null =
    Object.entries(SuccessMap).find(([key]) => key === type)?.[1] ?? null;

  if (isIncludeData) {
    const result = validateField(res, isIncludeData);

    if (!result.success && result.issue) {
      throw new Error(
        `Request of type "${type}" does not match the expected schema.\n\n Data received: ${JSON.stringify(res.body.data, null, 2)} \n\n Errors Are: ${JSON.stringify(result.issue, null, 2)} \n\n  `
      );
    }
  }
};
export default validateResponse;
