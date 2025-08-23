import emailQueue from '@/lib/queue';
import * as authRepository from '@/modules/auth/auth.repository';
import * as passwordUtils from '@/shared/utils/password';
import AppError from '@/shared/utils/api-error';
import { RegisterUserData, SanitizedUser } from './auth.types';
import * as tokenUtils from '@/shared/utils/verification-token';
import ErrorCodes from '@/shared/constants/error-codes';

const registerUser = async (data: RegisterUserData): Promise<SanitizedUser> => {
  if (await authRepository.findByEmail(data.email)) {
    throw new AppError({
      message: ErrorCodes.USER.USER_ALREADY_EXISTS.message,
      statusCode: ErrorCodes.USER.USER_ALREADY_EXISTS.statusCode,
      isOperational: true,
      isUnExpectedError: false,
      code: ErrorCodes.USER.USER_ALREADY_EXISTS.code,
    });
  }
  const hashedPasswordUtil = await passwordUtils.hashPassword(data.password);

  const user = await authRepository.createUser({
    name: data.name,
    email: data.email,
    hashedPassword: hashedPasswordUtil,
  });

  const token = tokenUtils.generateToken();
  const hashedToken = tokenUtils.hashToken(token);

  await authRepository.saveVerificationToken({
    userID: user.id,
    email: data.email,
    token: hashedToken,
  });

  await emailQueue.add('send-verification-email', {
    email: user.email,
    name: user.name,
    token: token,
  });

  return user;
};

const verifyEmailService = async (token: string): Promise<void> => {
  const hashedToken = tokenUtils.hashToken(token);
  await authRepository.verifyVerificationToken(hashedToken);
};

export { registerUser, verifyEmailService };
