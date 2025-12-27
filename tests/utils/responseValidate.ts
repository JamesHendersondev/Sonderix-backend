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
import type { CodePath } from '@/shared/utils/code-parser.util';
import { parseCode } from '@/shared/utils/code-parser.util';

const SCHEMA_MAP = {
  'S-AUTH.REGISTER': RegisterResponseDataSchema,
  'S-AUTH.LOGIN_SUCCESS': LoginResponseDataSchema,
  'S-AUTH.LOGIN_TFA_REQUIRED': LoginTfaResponseDataSchema,
  'S-AUTH.TFA_VERIFIED': TfaVerifiedResponseDataSchema,
  'S-AUTH.SESSION_REFRESHED': SessionRefreshedResponseDataSchema,
  'S-AUTH.CSRF_TOKEN_GENERATED': CsrfGenerateResponseDataSchema,
  'S-AUTH.SESSIONS_LISTED': ListSessionsResponseDataSchema,
  'S-ADMIN.USERS_LISTED': ListUsersResponseDataSchema,
  'S-BILLING.CHECKOUT_SESSION_CREATED': CheckoutUrlResponseDataSchema,
  'S-HEALTH.CHECK_SUCCESS': HealthResponseDataSchema,
  'S-TFA.SETUP_INITIATED': InitiateResponseDataSchema,
  'S-TFA.SETUP_COMPLETED': SetupCompleteResponseDataSchema,
  'S-USERS.PROFILE_FETCHED': ProfileFetchedResponseDataSchema,
  'S-USERS.PROFILE_UPDATED': ProfileUpdateResponseDataSchema,
  'S-USERS.AVATAR_UPLOAD_URL_GENERATED': AvatarUploadUrlResponseDataSchema,
  'S-USERS.AVATAR_UPLOAD_CONFIRMED': AvatarUploadConfirmedResponseDataSchema,
} as const;

const validateSchema = (
  res: Response,
  schema: ZodObject<any, any>
): { success: boolean; issue: null | ZodError['issues'] } => {
  const result = schema.safeParse(res.body.data);

  if (result.error) {
    return { issue: result.error.issues, success: false };
  }

  return { issue: null, success: true };
};

interface ValidationOverrides {
  code?: string;
  message?: string;
  statusCode?: number;
}

const validateResponse = (
  res: Response,
  type: CodePath,
  overrides?: ValidationOverrides
) => {
  const expected = parseCode(type);

  expect(res.body).toBeDefined();
  expect(res.body.code).toBe(overrides?.code ?? expected.code);
  expect(res.body.message).toBe(overrides?.message ?? expected.message);
  expect(res.statusCode).toBe(overrides?.statusCode ?? expected.statusCode);

  const schema = SCHEMA_MAP[type as keyof typeof SCHEMA_MAP];

  if (schema) {
    const result = validateSchema(res, schema);

    if (!result.success && result.issue) {
      throw new Error(
        `Response for "${type}" does not match expected schema.\n\n` +
          `Data received: ${JSON.stringify(res.body.data, null, 2)}\n\n` +
          `Errors: ${JSON.stringify(result.issue, null, 2)}`
      );
    }
  }
};

export default validateResponse;
