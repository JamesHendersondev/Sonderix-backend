import type { VerificationTokenPurpose } from '@prisma/client';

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

export type SocialProfile = {
  email: string;
  name: string;
  providerAccountId: string;
  picture?: string;
};

export type CreateAccountInput = {
  userId: string;
  type: string;
  provider: string;
  providerAccountId: string;
  refresh_token?: string;
  access_token?: string;
  expires_at?: number;
  token_type?: string;
  scope?: string;
  id_token?: string;
  session_state?: string;
};
