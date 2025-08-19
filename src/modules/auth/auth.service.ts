import emailQueue from '@/lib/queue';
import * as authRepository from '@/modules/auth/auth.repository';
import * as passwordUtils from '@/shared/utils/password';
import AppError from '@/shared/utils/api-error';
import { User } from '@prisma/client';
import { SanitizedUser } from './auth.types';

type RegisterUserData = { name?: string; email: string; password: string };

const registerUser = async (data: RegisterUserData): Promise<SanitizedUser> => {
  if (await authRepository.findByEmail(data.email)) {
    throw new AppError({
      message: 'User Already Exists. Please Use Different Email Address.',
      statusCode: 409,
      isOperational: true,
      isUnExpectedError: false,
      code: 'USER_EXISTS',
    });
  }
  const hashedPasswordUtil = await passwordUtils.hashPassword(data.password);

  const user = await authRepository.createUser({
    name: data.name,
    email: data.email,
    hashedPassword: hashedPasswordUtil,
  });

  await emailQueue.add('send-verification-email', {
    email: user.email,
    name: user.name,
  });

  const { hashedPassword, ...userWithoutPassword } = user;
  return userWithoutPassword;
};

export default registerUser;
