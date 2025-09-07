import emailQueue from '@/lib/queue';
import * as userRepository from '@/modules/users/users.repository';
import * as passwordUtils from '@/shared/utils/password';
import AppError from '@/shared/utils/api-error';
import { RegisterUserData, SanitizedUser } from '@/modules/auth/auth.types';
import * as tokenUtils from '@/shared/utils/verification-token';
import ErrorCodes from '@/shared/constants/error-codes';
import * as jwtUtils from '@/shared/utils/jwt';

const registerUser = async (data: RegisterUserData): Promise<SanitizedUser> => {
  if (await userRepository.findByEmail(data.email)) {
    throw new AppError({
      message: ErrorCodes.USER.USER_ALREADY_EXISTS.message,
      statusCode: ErrorCodes.USER.USER_ALREADY_EXISTS.statusCode,
      isOperational: true,
      isUnExpectedError: false,
      code: ErrorCodes.USER.USER_ALREADY_EXISTS.code,
    });
  }
  const hashedPasswordUtil = await passwordUtils.hashPassword(data.password);

  const user = await userRepository.createUser({
    name: data.name,
    email: data.email,
    hashedPassword: hashedPasswordUtil,
  });

  const token = tokenUtils.generateToken();
  const hashedToken = tokenUtils.hashToken(token);

  await userRepository.createVerificationToken({
    userID: user.id,
    email: data.email,
    token: hashedToken,
    purpose: 'EMAIL_VERIFICATION',
  });

  await emailQueue.add('send-verification-email', {
    email: user.email,
    name: user.name,
    token: token,
  });

  return user;
};

const loginUser = async (
  email: string,
  password: string
): Promise<{ accessToken: string }> => {
  const user = await userRepository.findByEmail(email);

  if (!user) {
    throw new AppError({
      message: ErrorCodes.USER.USER_NOT_FOUND.message,
      statusCode: ErrorCodes.USER.USER_NOT_FOUND.statusCode,
      isOperational: true,
      code: ErrorCodes.USER.USER_NOT_FOUND.code,
    });
  }

  if (!user.emailVerified) {
    throw new AppError({
      message: ErrorCodes.AUTH.EMAIL_NOT_VERIFIED.message,
      statusCode: ErrorCodes.AUTH.EMAIL_NOT_VERIFIED.statusCode,
      isOperational: true,
      code: ErrorCodes.AUTH.EMAIL_NOT_VERIFIED.code,
    });
  }

  const isValidPassword = await passwordUtils.comparePassword(
    password,
    user.hashedPassword
  );

  if (!isValidPassword) {
    throw new AppError({
      message: ErrorCodes.AUTH.INVALID_PASSWORD.message,
      statusCode: ErrorCodes.AUTH.INVALID_PASSWORD.statusCode,
      isOperational: true,
      code: ErrorCodes.AUTH.INVALID_PASSWORD.code,
    });
  }

  const token = jwtUtils.generateToken({
    userId: user.id,
    role: user.role,
  });

  return { accessToken: token };
};

const verifyEmail = async (token: string): Promise<void> => {
  const hashedToken = tokenUtils.hashToken(token);
  await userRepository.findAndDeleteToken(hashedToken, 'EMAIL_VERIFICATION');
};

const resendVerificationEmail = async (email: string): Promise<void> => {
  const user = await userRepository.findByEmail(email);

  if (!user) {
    throw new AppError({
      message: ErrorCodes.USER.USER_NOT_FOUND.message,
      statusCode: ErrorCodes.USER.USER_NOT_FOUND.statusCode,
      isOperational: true,
      code: ErrorCodes.USER.USER_NOT_FOUND.code,
    });
  }

  if (await userRepository.isUserVerified(user.id)) {
    throw new AppError({
      message: ErrorCodes.AUTH.EMAIL_ALREADY_VERIFIED.message,
      statusCode: ErrorCodes.AUTH.EMAIL_ALREADY_VERIFIED.statusCode,
      isOperational: true,
      code: ErrorCodes.AUTH.EMAIL_ALREADY_VERIFIED.code,
    });
  }

  const token = tokenUtils.generateToken();
  const hashedToken = tokenUtils.hashToken(token);

  await userRepository.createVerificationToken({
    userID: user.id,
    email: user.email,
    token: hashedToken,
    purpose: 'EMAIL_VERIFICATION',
  });

  await emailQueue.add('send-verification-email', {
    email: user.email,
    name: user.name,
    token: token,
  });
};

export { registerUser, verifyEmail, resendVerificationEmail, loginUser };
