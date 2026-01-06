import type { User } from '@prisma/client';
import { differenceInMinutes } from 'date-fns';

import emailQueue from '@/lib/queue';
import type { AuthRepository } from '@/modules/auth/auth.repository';
import type { TfaRepository } from '@/modules/tfa/tfa.repository';
import { verifyTotpToken } from '@/modules/tfa/tfa.util';
import type { UserRepository } from '@/modules/users/users.repository';
import * as cryptoModel from '@/shared/utils/crypto';
import getCountryFromIp from '@/shared/utils/geoip.util';
import * as passwordUtils from '@/shared/utils/password';
import * as tokenUtils from '@/shared/utils/verification-token';

import ErrorCodes from '../constants/error-codes';
import AppError from './api-error';

export interface AdaptiveVerification {
  totp?: string;
  otp?: string;
}

interface SecurityCheckResult {
  needPasswordReset: boolean;
  isCountryMismatch: boolean;
}

const accountSecurity = (
  authRepository: AuthRepository,
  userRepository: UserRepository,
  tfaRepository: TfaRepository
) => {
  return async (
    user: User,
    ip: string,
    password: string,
    reqID: string,
    adaptiveVerification?: AdaptiveVerification
  ): Promise<SecurityCheckResult> => {
    if (
      (user.status === 'LOCKED' || user.status === 'TEMP_LOCKED') &&
      adaptiveVerification?.totp
    ) {
      if (!user.emailVerified) {
        throw new AppError({
          message: ErrorCodes.AUTH.EMAIL_NOT_VERIFIED.message,
          statusCode: ErrorCodes.AUTH.EMAIL_NOT_VERIFIED.statusCode,
          isOperational: true,
          code: ErrorCodes.AUTH.EMAIL_NOT_VERIFIED.code,
        });
      }

      const authenticator = await tfaRepository.findAuthenticatorByUserId(
        user.id
      );

      if (
        !authenticator ||
        !authenticator.active ||
        !authenticator.encryptedTotpSecret
      ) {
        throw new AppError({
          message: ErrorCodes.AUTH.AUTHENTICATOR_NOT_FOUND.message,
          statusCode: ErrorCodes.AUTH.AUTHENTICATOR_NOT_FOUND.statusCode,
          isOperational: true,
          code: ErrorCodes.AUTH.AUTHENTICATOR_NOT_FOUND.code,
        });
      }

      const decryptedSecret = cryptoModel.decrypt(
        authenticator.encryptedTotpSecret
      );

      const isValidTotp = verifyTotpToken(
        adaptiveVerification.totp,
        decryptedSecret
      );

      if (!isValidTotp) {
        throw new AppError({
          message: ErrorCodes.AUTH.INVALID_OTP.message,
          statusCode: ErrorCodes.AUTH.INVALID_OTP.statusCode,
          isOperational: true,
          code: ErrorCodes.AUTH.INVALID_OTP.code,
        });
      }

      await authRepository.resetFailedAttempts(user.id, true);
      return { needPasswordReset: true, isCountryMismatch: false };
    }

    if (
      (user.status === 'LOCKED' || user.status === 'TEMP_LOCKED') &&
      adaptiveVerification?.otp
    ) {
      await userRepository.findAndDeleteToken(
        tokenUtils.hashToken(adaptiveVerification.otp),
        ['ADAPTIVE_OTP']
      );

      await authRepository.resetFailedAttempts(user.id, true);
      return { needPasswordReset: true, isCountryMismatch: false };
    }

    const isValidPassword = await passwordUtils.comparePassword(
      password,
      user.hashedPassword
    );

    if (!isValidPassword) {
      const currentTime = new Date();
      const lockInfo = await authRepository.incrementFailedAttempts(user.id);

      if (lockInfo) {
        const minutesSinceLock = differenceInMinutes(
          currentTime,
          new Date(lockInfo.time)
        );

        if (minutesSinceLock <= 10 && lockInfo.failedLoginTry === 1) {
          throw new AppError({
            message: ErrorCodes.AUTH.TEMPORARY_LOCK.message,
            statusCode: ErrorCodes.AUTH.TEMPORARY_LOCK.statusCode,
            isOperational: true,
            code: ErrorCodes.AUTH.TEMPORARY_LOCK.code,
          });
        }

        if (minutesSinceLock > 10 && lockInfo.failedLoginTry === 1) {
          await authRepository.resetFailedAttempts(user.id, false);
        }

        if (lockInfo.failedLoginTry >= 2) {
          const token = tokenUtils.generateToken();
          const hashedToken = tokenUtils.hashToken(token);

          await userRepository.createVerificationToken({
            userID: user.id,
            email: user.email,
            token: hashedToken,
            purpose: 'ADAPTIVE_OTP',
          });

          await emailQueue.add('Adaptive-Email-Verification', {
            email: user.email,
            name: user.name,
            token: token,
            _meta: { requestId: reqID },
          });

          throw new AppError({
            message: ErrorCodes.AUTH.FULL_VERIFICATION_REQUIRED.message,
            statusCode: ErrorCodes.AUTH.FULL_VERIFICATION_REQUIRED.statusCode,
            isOperational: true,
            code: ErrorCodes.AUTH.FULL_VERIFICATION_REQUIRED.code,
          });
        }
      }

      throw new AppError({
        message: ErrorCodes.AUTH.INVALID_PASSWORD.message,
        statusCode: ErrorCodes.AUTH.INVALID_PASSWORD.statusCode,
        isOperational: true,
        code: ErrorCodes.AUTH.INVALID_PASSWORD.code,
      });
    }

    const authenticator = await tfaRepository.findAuthenticatorByUserId(
      user.id
    );
    const hasActiveTfa = authenticator?.active ?? false;

    let isCountryMismatch = false;

    if (!hasActiveTfa) {
      const country = getCountryFromIp(ip);
      const allSessions = await authRepository.findSessionsByUserId(user.id);

      isCountryMismatch =
        allSessions && allSessions.length >= 5
          ? (() => {
              if (!country || country === 'Unknown') {
                return false;
              }

              const recentSessions = allSessions
                .sort(
                  (a, b) =>
                    new Date(b.createdAt).getTime() -
                    new Date(a.createdAt).getTime()
                )
                .slice(0, 5);

              const knownCountries = [
                ...new Set(
                  recentSessions
                    .map((session) => session.ipCountry)
                    .filter((c) => c && c !== 'Unknown')
                ),
              ];

              if (knownCountries.length === 0) {
                return false;
              }

              return (
                knownCountries.length >= 1 && !knownCountries.includes(country)
              );
            })()
          : false;
    }

    return {
      needPasswordReset: false,
      isCountryMismatch,
    };
  };
};

export default accountSecurity;
