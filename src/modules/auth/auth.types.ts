import type { Role, User, VerificationTokenPurpose } from '@prisma/client';

export type RegisterUserData = {
  name?: string;
  email: string;
  password: string;
};

export type VerificationEmailInput =
  | {
      userID: string;
      email?: string;
      token: string;
      purpose: VerificationTokenPurpose;
    }
  | {
      userID?: string;
      email: string;
      token: string;
      purpose: VerificationTokenPurpose;
    };

export type SanitizedUser = Pick<
  User,
  'id' | 'email' | 'name' | 'role' | 'emailVerified' | 'avatarUrl'
>;

// Response Type

export interface RegisterResponseData {
  email: string;
  name: string | null;
  role: Role;
  isEmailVerified: boolean;
}

export interface LoginTfaResponseData {
  tfaRequired: boolean;
  accessToken: string;
  challengeToken: string;
}

export interface LoginResponseData {
  tfaRequired: boolean;
  accessToken: string;
}

export interface TfaVerifiedResponseData {
  accessToken: string;
}

export interface SessionRefreshedResponseData {
  accessToken: string;
}

export interface CsrfGenerateResponseData {
  csrfToken: string;
}

export type SessionData = {
  id: string;
  ipAddress: string | null;
  device: string | null;
  lastUsedAt: Date;
  isCurrent: boolean;
};

export type ListSessionsResponseData = {
  sessions: SessionData[];
};
