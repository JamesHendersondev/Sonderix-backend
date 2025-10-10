import { User, VerificationTokenPurpose } from '@prisma/client';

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

export type SanitizedUser = Omit<
  User,
  | 'hashedPassword'
  | 'id'
  | 'emailVerified'
  | 'createdAt'
  | 'updatedAt'
  | 'stripeCustomerId'
>;
