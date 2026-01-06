import { inject, injectable } from 'tsyringe';

import prisma from '@/lib/prisma';
import emailQueue from '@/lib/queue';
import { UserGuardService } from '@/modules/users/user-guard.service';
import { UserRepository } from '@/modules/users/users.repository';
import { BaseService } from '@/shared/utils/base-service';
import * as jwtUtils from '@/shared/utils/jwt';
import * as passwordUtils from '@/shared/utils/password';
import * as tokenUtils from '@/shared/utils/verification-token';

@injectable()
class AccountService extends BaseService {
  constructor(
    @inject(UserGuardService)
    private readonly userGuardService: UserGuardService,
    @inject(UserRepository) private readonly userRepository: UserRepository
  ) {
    super();
  }

  async passwordResetVerification(email: string, reqID: string): Promise<void> {
    const user = await this.userGuardService.requireUser({ email: email });

    const token = tokenUtils.generateToken();
    const hashedToken = tokenUtils.hashToken(token);

    await this.userRepository.createVerificationToken({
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
    verificationToken?: string,
    newPassword?: string,
    authHeader?: string
  ): Promise<void> {
    if (authHeader && newPassword) {
      const token = authHeader.split(' ')[1];
      const userPayload = jwtUtils.verifyAccessToken(token);

      if (userPayload.token_type !== 'passwordReset') {
        this.error('E-AUTH.INVALID_TOKEN');
      }

      await prisma.$transaction(async (tx) => {
        const { id } =
          await this.userRepository.findAndDeletePasswordResetAccessToken(
            token,
            tx
          );
        const hashedPassword = await passwordUtils.hashPassword(newPassword);

        await this.userRepository.updateUserPassword(
          id,
          hashedPassword,
          undefined,
          tx
        );
      });
    } else if (verificationToken && newPassword) {
      const hashedToken = tokenUtils.hashToken(verificationToken);
      await prisma.$transaction(async (tx) => {
        const user = await this.userRepository.findAndDeleteToken(
          hashedToken,
          ['PASSWORD_RESET'],
          tx
        );
        const hashedPassword = await passwordUtils.hashPassword(newPassword);
        await this.userRepository.updateUserPassword(
          user.userId,
          hashedPassword,
          undefined,
          tx
        );
      });
    }
  }
}

export { AccountService };
