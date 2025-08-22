import { User } from '@prisma/client';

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
    }
  | {
      userID?: string;
      email: string;
      token: string;
    };

export type SanitizedUser = Omit<User, 'hashedPassword'>;
