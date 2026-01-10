import { inject, injectable } from 'tsyringe';

import { TfaRepository } from '@/modules/tfa/tfa.repository';
import {
  generateOtpAuthUrl,
  generateTotpSecret,
  verifyTotpToken,
} from '@/modules/tfa/tfa.util';
import { UserGuardService } from '@/modules/users/user-guard.service';
import { BaseService } from '@/shared/utils/base-service';
import { decrypt, encrypt, generateRecoveryCodes } from '@/shared/utils/crypto';
import { comparePassword, hashPassword } from '@/shared/utils/password';

@injectable()
class TfaService extends BaseService {
  constructor(
    @inject(UserGuardService)
    private readonly userGuardService: UserGuardService,
    @inject(TfaRepository) private readonly tfaRepository: TfaRepository
  ) {
    super();
  }

  async initiateTfaSetup(
    userId: string
  ): Promise<{ qrCodeURL: string; manualEntryCode: string }> {
    const user = await this.userGuardService.requireUser({ userId });

    if (user.authenticator) {
      this.error('E-AUTH.AUTHENTICATOR_ALREADY_EXISTS');
    }

    const secret = generateTotpSecret();

    const qrCodeURL = generateOtpAuthUrl(user.email, secret);
    const encryptedSecret = encrypt(secret);

    await this.tfaRepository.createTotpAuthenticator({
      encryptedTotpSecret: encryptedSecret,
      userID: user.id,
    });

    return {
      qrCodeURL,
      manualEntryCode: secret,
    };
  }

  async enableTfa(
    userID: string,
    token: string
  ): Promise<{ recoveryCodes: string[] }> {
    const findAuth = await this.tfaRepository.findAuthenticatorByUserId(userID);

    if (!findAuth) {
      this.error('E-AUTH.AUTHENTICATOR_NOT_FOUND');
    }

    if (!findAuth.encryptedTotpSecret) {
      this.error('E-AUTH.AUTHENTICATOR_NOT_FOUND');
    }

    if (findAuth.active) {
      this.error('E-AUTH.TFA_ALREADY_ENABLED');
    }

    const decryptSecret = decrypt(findAuth.encryptedTotpSecret);
    const verifySecret = verifyTotpToken(token, decryptSecret);

    if (!verifySecret) {
      this.error('E-AUTH.INVALID_OTP');
    }

    const recoveryCodes = generateRecoveryCodes();
    const hashedRecoveryCodes = await Promise.all(
      recoveryCodes.map(async (code: string) => {
        return await hashPassword(code);
      })
    );

    await this.tfaRepository.activateAuthenticator(userID, hashedRecoveryCodes);

    return {
      recoveryCodes,
    };
  }

  async disableTfa(userId: string, password: string): Promise<void> {
    const user = await this.userGuardService.requireUser({ userId });

    if (!user.hashedPassword) {
      this.error('E-AUTH.INVALID_PASSWORD');
    }

    const isValidPassword = await comparePassword(
      password,
      user.hashedPassword
    );

    if (!isValidPassword) {
      this.error('E-AUTH.INVALID_PASSWORD');
    }

    const authenticator = await this.tfaRepository.findAuthenticatorByUserId(
      user.id
    );

    if (!authenticator || !authenticator.active) {
      this.error('E-AUTH.AUTHENTICATOR_NOT_FOUND');
    }

    await this.tfaRepository.deleteAuthenticator(user.id);
  }
}

export { TfaService };
