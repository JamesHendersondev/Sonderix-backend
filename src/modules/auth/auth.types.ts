import { User } from '@prisma/client';

export type RegisterUserData = {
  name?: string;
  email: string;
  password: string;
};

export type findUserByEmail = {
  email: string;
};

export type SanitizedUser = Omit<User, 'hashedPassword'>;
