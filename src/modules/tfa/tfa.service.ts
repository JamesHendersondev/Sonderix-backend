import { tfaRepository } from '@/modules/tfa/tfa.repository';
import {
  generateOtpAuthUrl,
  generateTotpSecret,
  verifyTotpToken,
} from '@/modules/tfa/tfa.util';
import { userGuardService } from '@/modules/users/user-guard.service';
import { BaseService } from '@/shared/utils/base-service';
import { decrypt, encrypt, generateRecoveryCodes } from '@/shared/utils/crypto';
import { hashPassword } from '@/shared/utils/password';

class TfaService extends BaseService {
  // eslint-disable-next-line @typescript-eslint/no-useless-constructor
  constructor() {
    super();
  }

  async initiateTfaSetup(
    userId: string
  ): Promise<{ qrCodeURL: string; manualEntryCode: string }> {
    const user = await userGuardService.requireUser({ userId });

    if (user.authenticator) {
      this.error('E-AUTH.AUTHENTICATOR_ALREADY_EXISTS');
    }

    const secret = generateTotpSecret();

    const qrCodeURL = generateOtpAuthUrl(user.email, secret);
    const encryptedSecret = encrypt(secret);

    await tfaRepository.createTotpAuthenticator({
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
    const findAuth = await tfaRepository.findAuthenticatorByUserId(userID);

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

    await tfaRepository.activateAuthenticator(userID, hashedRecoveryCodes);

    return {
      recoveryCodes,
    };
  }
}

const tfaService = new TfaService();

export { tfaService };
