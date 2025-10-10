import emailQueue from '@/lib/queue';
import * as userRepository from '@/modules/users/users.repository';
import * as passwordUtils from '@/shared/utils/password';
import AppError from '@/shared/utils/api-error';
import * as tokenUtils from '@/shared/utils/verification-token';
import ErrorCodes from '@/shared/constants/error-codes';
import { deleteAllUserSession } from '../auth/auth.repository';

const PasswordResetVerification = async (email: string): Promise<void> => {
  const user = await userRepository.findByEmail(email);

  if (!user) {
    throw new AppError({
      message: ErrorCodes.AUTH.PASSWORD_RESET_SENT.message,
      statusCode: ErrorCodes.AUTH.PASSWORD_RESET_SENT.statusCode,
      isOperational: true,
      code: ErrorCodes.AUTH.PASSWORD_RESET_SENT.code,
    });
  }

  const token = tokenUtils.generateToken();
  const hashedToken = tokenUtils.hashToken(token);

  await userRepository.createVerificationToken({
    userID: user.id,
    email: user.email,
    token: hashedToken,
    purpose: 'PASSWORD_RESET',
  });

  await emailQueue.add('send-password-reset-email', {
    email: user.email,
    name: user.name,
    token: token,
  });
};

const resetPassword = async (
  verificationToken: string,
  newPassword: string
): Promise<void> => {
  const hashedToken = tokenUtils.hashToken(verificationToken);
  const user = await userRepository.findAndDeleteToken(
    hashedToken,
    'PASSWORD_RESET'
  );
  const hashedPassword = await passwordUtils.hashPassword(newPassword);
  await userRepository.updateUserPassword(user.userID, hashedPassword);
  await deleteAllUserSession(user.userID);
};

export { PasswordResetVerification, resetPassword };
