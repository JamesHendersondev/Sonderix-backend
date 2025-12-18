import prisma from '@/lib/prisma';
import emailQueue from '@/lib/queue';
import { userGuardService } from '@/modules/users/user-guard.service';
import { userRepository } from '@/modules/users/users.repository';
import { BaseService } from '@/shared/utils/base-service';
import * as passwordUtils from '@/shared/utils/password';
import * as tokenUtils from '@/shared/utils/verification-token';

class AccountService extends BaseService {
  // eslint-disable-next-line @typescript-eslint/no-useless-constructor
  constructor() {
    super();
  }

  async passwordResetVerification(email: string, reqID: string): Promise<void> {
    const user = await userGuardService.requireUser({ email: email });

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
      _meta: { requestId: reqID },
    });
  }

  async resetPassword(
    verificationToken: string,
    newPassword: string
  ): Promise<void> {
    const hashedToken = tokenUtils.hashToken(verificationToken);
    await prisma.$transaction(async (tx) => {
      const user = await userRepository.findAndDeleteToken(
        hashedToken,
        ['PASSWORD_RESET'],
        tx
      );
      const hashedPassword = await passwordUtils.hashPassword(newPassword);
      await userRepository.updateUserPassword(
        user.userId,
        hashedPassword,
        undefined,
        tx
      );
    });
  }
}

const accountService = new AccountService();

export { accountService };
