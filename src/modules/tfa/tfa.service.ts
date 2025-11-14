import { tfaRepository } from '@/modules/tfa/tfa.repository';
import {
  generateOtpAuthUrl,
  generateTotpSecret,
  verifyTotpToken,
} from '@/modules/tfa/tfa.util';
import ErrorCodes from '@/shared/constants/error-codes';
import AppError from '@/shared/utils/api-error';
import { decrypt, encrypt, generateRecoveryCodes } from '@/shared/utils/crypto';
import { hashPassword } from '@/shared/utils/password';

import { userGuardService } from '../users/user-guard.service';

const initiateTfaSetup = async (
  userId: string
): Promise<{ qrCodeURL: string; manualEntryCode: string }> => {
  const user = await userGuardService.requireUser({ userId });

  if (user.authenticator) {
    throw new AppError({
      message: ErrorCodes.AUTH.AUTHENTICATOR_ALREADY_EXISTS.message,
      statusCode: ErrorCodes.AUTH.AUTHENTICATOR_ALREADY_EXISTS.statusCode,
      isOperational: true,
      code: ErrorCodes.AUTH.AUTHENTICATOR_ALREADY_EXISTS.code,
    });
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
};

const enableTfa = async (
  userID: string,
  token: string
): Promise<{ recoveryCodes: string[] }> => {
  const findAUth = await tfaRepository.findAuthenticatorByUserId(userID);

  if (!findAUth || !findAUth.encryptedTotpSecret) {
    throw new AppError({
      message: ErrorCodes.AUTH.AUTHENTICATOR_NOT_FOUND.message,
      statusCode: ErrorCodes.AUTH.AUTHENTICATOR_NOT_FOUND.statusCode,
      isOperational: true,
      code: ErrorCodes.AUTH.AUTHENTICATOR_NOT_FOUND.code,
    });
  } else if (findAUth.active) {
    throw new AppError({
      message: ErrorCodes.AUTH.TFA_ALREADY_ENABLED.message,
      statusCode: ErrorCodes.AUTH.TFA_ALREADY_ENABLED.statusCode,
      isOperational: true,
      code: ErrorCodes.AUTH.TFA_ALREADY_ENABLED.code,
    });
  }

  const decryptSecret = decrypt(findAUth.encryptedTotpSecret);
  const verifySecret = verifyTotpToken(token, decryptSecret);

  if (!verifySecret) {
    throw new AppError({
      message: ErrorCodes.AUTH.INVALID_OTP.message,
      statusCode: ErrorCodes.AUTH.INVALID_OTP.statusCode,
      isOperational: true,
      code: ErrorCodes.AUTH.INVALID_OTP.code,
    });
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
};

export { enableTfa, initiateTfaSetup };
