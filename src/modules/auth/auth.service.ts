import type { Session } from '@prisma/client';
import { addSeconds, differenceInMinutes, isAfter, isBefore } from 'date-fns';
import { inject, injectable } from 'tsyringe';
import { UAParser } from 'ua-parser-js';

import prisma from '@/lib/prisma';
import emailQueue from '@/lib/queue';
import { AuditService } from '@/modules/audit/audit.service';
import { AuditAction } from '@/modules/audit/audit.types';
import { cacheRepository } from '@/modules/auth/auth.cache';
import { AuthRepository } from '@/modules/auth/auth.repository';
import type {
  RegisterUserData,
  SocialProfile,
} from '@/modules/auth/auth.types';
import { TfaRepository } from '@/modules/tfa/tfa.repository';
import { verifyTotpToken } from '@/modules/tfa/tfa.util';
import type {
  SanitizedUserType,
  SessionDataType,
} from '@/modules/types/response.type';
import { UserGuardService } from '@/modules/users/user-guard.service';
import { UserRepository } from '@/modules/users/users.repository';
import ErrorCodes from '@/shared/constants/error-codes';
import { TOKEN_EXPIRATION } from '@/shared/constants/expiration';
import accountSecurity from '@/shared/utils/accountSecurity';
import AppError from '@/shared/utils/api-error';
import { BaseService } from '@/shared/utils/base-service';
import * as cryptoModel from '@/shared/utils/crypto';
import getCountryFromIp from '@/shared/utils/geoip.util';
import * as jwtUtils from '@/shared/utils/jwt';
import * as passwordUtils from '@/shared/utils/password';
import * as tokenUtils from '@/shared/utils/verification-token';

interface LoginSuccessResult {
  TFA_NOT_Required: {
    accessToken: string;
    refreshToken: string;
    refreshExpires: Date;
  } | null;
  RESET_PASSWORD: {
    userIdentifier: string | null;
    passwordResetAccessToken: string | null;
  };
  TFA_Required: {
    challengeToken: string;
  } | null;
  ADAPTIVE_LOGIN: {
    userIdentifier: string;
  } | null;
}

@injectable()
class AuthService extends BaseService {
  constructor(
    @inject(AuthRepository) private readonly authRepository: AuthRepository,
    @inject(TfaRepository) private readonly tfaRepository: TfaRepository,
    @inject(UserGuardService)
    private readonly userGuardService: UserGuardService,
    @inject(UserRepository) private readonly userRepository: UserRepository,
    @inject(AuditService) private readonly auditService: AuditService
  ) {
    super();
  }
  async registerUser(
    data: RegisterUserData,
    reqID: string
  ): Promise<SanitizedUserType> {
    if (await this.userRepository.findFullUser({ email: data.email })) {
      this.error('E-USER.USER_ALREADY_EXISTS');
    }

    const hashedPasswordUtil = await passwordUtils.hashPassword(data.password);

    const token = tokenUtils.generateToken();
    const hashedToken = tokenUtils.hashToken(token);
    const verificationExpires = new Date(
      Date.now() + TOKEN_EXPIRATION.EMAIL_VERIFICATION
    );

    const user = await this.userRepository.createUserWithVerificationToken({
      name: data.name,
      email: data.email,
      hashedPassword: hashedPasswordUtil,
      verificationToken: {
        hashedToken,
        purpose: 'EMAIL_VERIFICATION',
        expires: verificationExpires,
      },
    });

    await emailQueue.add('send-verification-email', {
      email: user.email,
      name: user.name,
      token: token,
      _meta: { requestId: reqID },
    });

    await this.auditService.log({
      action: AuditAction.AUTH_REGISTER,
      actorId: user.id,
      requestId: reqID,
    });

    return user;
  }

  async loginUser(
    email: string,
    password: string,
    ip: string,
    reqID: string
  ): Promise<LoginSuccessResult> {
    const user = await this.userGuardService.requireUser({ email });

    if (user.status === 'LOCKED') {
      return {
        TFA_NOT_Required: null,
        TFA_Required: null,
        ADAPTIVE_LOGIN: {
          userIdentifier: user.email,
        },
        RESET_PASSWORD: {
          passwordResetAccessToken: null,
          userIdentifier: null,
        },
      };
    }

    if (user.status === 'TEMP_LOCKED' && user.statusChangeTime) {
      const minutesSinceLock = differenceInMinutes(
        new Date(),
        user.statusChangeTime
      );

      if (minutesSinceLock <= 10) {
        throw new AppError({
          message: ErrorCodes.AUTH.TEMPORARY_LOCK.message,
          statusCode: ErrorCodes.AUTH.TEMPORARY_LOCK.statusCode,
          isOperational: true,
          code: ErrorCodes.AUTH.TEMPORARY_LOCK.code,
        });
      }
    }

    if (!user.emailVerified) {
      throw new AppError({
        message: ErrorCodes.AUTH.EMAIL_NOT_VERIFIED.message,
        statusCode: ErrorCodes.AUTH.EMAIL_NOT_VERIFIED.statusCode,
        isOperational: true,
        code: ErrorCodes.AUTH.EMAIL_NOT_VERIFIED.code,
      });
    }

    if (!user.hashedPassword) {
      throw new AppError({
        message: ErrorCodes.AUTH.PASSWORD_NOT_SET.message,
        statusCode: ErrorCodes.AUTH.PASSWORD_NOT_SET.statusCode,
        isOperational: true,
        code: ErrorCodes.AUTH.PASSWORD_NOT_SET.code,
      });
    }

    const checkSecurity = accountSecurity(
      this.authRepository,
      this.userRepository,
      this.tfaRepository
    );

    const result = await checkSecurity(user, ip, password, reqID);

    const authenticator = await this.tfaRepository.findAuthenticatorByUserId(
      user.id
    );
    const hasActiveTfa = authenticator?.active ?? false;

    const refreshToken = cryptoModel.generateRefreshToken();
    const hashedRefreshToken = cryptoModel.hmacHash(refreshToken);

    const session = await this.authRepository.createSession(
      user.id,
      hashedRefreshToken,
      {
        address: ip,
        country: getCountryFromIp(ip),
      }
    );

    if (result.isCountryMismatch && !hasActiveTfa) {
      const token = tokenUtils.generateToken();
      const hashedToken = tokenUtils.hashToken(token);

      await this.userRepository.createVerificationToken({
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

      return {
        TFA_NOT_Required: null,
        TFA_Required: null,
        ADAPTIVE_LOGIN: {
          userIdentifier: user.email,
        },
        RESET_PASSWORD: {
          passwordResetAccessToken: null,
          userIdentifier: null,
        },
      };
    }

    if (result.needPasswordReset) {
      const passwordResetToken = jwtUtils.signAccessToken(
        session.id,
        user.role,
        'passwordReset'
      );

      await this.userRepository.updatePasswordResetAccessToken(
        user.id,
        passwordResetToken
      );

      return {
        TFA_NOT_Required: null,
        TFA_Required: null,
        ADAPTIVE_LOGIN: null,
        RESET_PASSWORD: {
          passwordResetAccessToken: passwordResetToken,
          userIdentifier: user.email,
        },
      };
    }

    if (!hasActiveTfa) {
      await this.auditService.log({
        action: AuditAction.AUTH_LOGIN,
        actorId: user.id,
        actorIp: ip,
        requestId: reqID,
      });

      const accessToken = jwtUtils.signAccessToken(session.id, user.role);
      return {
        TFA_NOT_Required: {
          accessToken,
          refreshToken,
          refreshExpires: session.expires,
        },
        TFA_Required: null,
        ADAPTIVE_LOGIN: null,
        RESET_PASSWORD: {
          passwordResetAccessToken: null,
          userIdentifier: null,
        },
      };
    }

    const challengeToken = jwtUtils.signAccessToken(
      session.id,
      user.role,
      'temporary'
    );

    return {
      TFA_NOT_Required: null,
      TFA_Required: {
        challengeToken,
      },
      ADAPTIVE_LOGIN: null,
      RESET_PASSWORD: {
        passwordResetAccessToken: null,
        userIdentifier: null,
      },
    };
  }

  // ... rest of the methods
  async loginOut(userId: string, sessionId: string): Promise<void> {
    const session = await this.authRepository.findSessionBySessionId(sessionId);
    if (!session || session.userId !== userId) {
      this.error('E-AUTH.SESSION_NOT_FOUND');
    }
    await this.authRepository.deleteSession(session.id);
    await cacheRepository.clearSessionCache(session.id);
  }

  async verifyEmailWithToken(
    token: string,
    ip: string
  ): Promise<{
    passwordResetAccessToken: string | null;
    userIdentifier: string | null;
  }> {
    const hashedToken = tokenUtils.hashToken(token);

    return await prisma.$transaction(async (tx) => {
      const { userId, purpose, unconfirmedEmail, user } =
        await this.userRepository.findAndDeleteToken(
          hashedToken,
          ['EMAIL_VERIFICATION', 'EMAIL_CHANGE_VERIFICATION', 'ADAPTIVE_OTP'],
          tx
        );

      if (purpose === 'EMAIL_CHANGE_VERIFICATION') {
        if (!unconfirmedEmail) {
          this.error('E-USER.NEW_EMAIL_NOT_FOUND');
        }

        await this.userRepository.updateEmail(userId, unconfirmedEmail, tx);
      }

      if (purpose === 'EMAIL_VERIFICATION') {
        await this.userRepository.updateVerificationState(userId, tx);
      }

      if (
        purpose === 'ADAPTIVE_OTP' &&
        (user.status == 'LOCKED' || user.status === 'TEMP_LOCKED')
      ) {
        await this.authRepository.resetFailedAttempts(user.id, true);

        const refreshToken = cryptoModel.generateRefreshToken();
        const hashedRefreshToken = cryptoModel.hmacHash(refreshToken);

        const session = await this.authRepository.createSession(
          user.id,
          hashedRefreshToken,
          {
            address: ip,
            country: getCountryFromIp(ip),
          }
        );

        const passwordResetToken = jwtUtils.signAccessToken(
          session.id,
          user.role,
          'passwordReset'
        );

        await this.userRepository.updatePasswordResetAccessToken(
          user.id,
          passwordResetToken
        );

        return {
          passwordResetAccessToken: passwordResetToken,
          userIdentifier: user.email,
        };
      }

      return {
        passwordResetAccessToken: null,
        userIdentifier: null,
      };
    });
  }

  async verifyEmailWithTotp(
    email: string,
    totp: string,
    ip: string
  ): Promise<{
    passwordResetAccessToken: string | null;
    userIdentifier: string | null;
  }> {
    const user = await this.userGuardService.requireUser({ email });

    if (user.status !== 'LOCKED' && user.status !== 'TEMP_LOCKED') {
      throw new AppError({
        message: 'User account is not locked',
        statusCode: 400,
        isOperational: true,
        code: 'USER_NOT_LOCKED',
      });
    }

    const authenticator = await this.tfaRepository.findAuthenticatorByUserId(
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

    const isValidTotp = verifyTotpToken(totp, decryptedSecret);

    if (!isValidTotp) {
      throw new AppError({
        message: ErrorCodes.AUTH.INVALID_OTP.message,
        statusCode: ErrorCodes.AUTH.INVALID_OTP.statusCode,
        isOperational: true,
        code: ErrorCodes.AUTH.INVALID_OTP.code,
      });
    }

    await this.authRepository.resetFailedAttempts(user.id, true);

    const refreshToken = cryptoModel.generateRefreshToken();
    const hashedRefreshToken = cryptoModel.hmacHash(refreshToken);

    const session = await this.authRepository.createSession(
      user.id,
      hashedRefreshToken,
      {
        address: ip,
        country: getCountryFromIp(ip),
      }
    );

    const passwordResetToken = jwtUtils.signAccessToken(
      session.id,
      user.role,
      'passwordReset'
    );

    await this.userRepository.updatePasswordResetAccessToken(
      user.id,
      passwordResetToken
    );

    return {
      passwordResetAccessToken: passwordResetToken,
      userIdentifier: user.email,
    };
  }
  async resendVerificationEmail(email: string, reqID: string): Promise<void> {
    const user = await this.userGuardService.requireUser({ email: email });

    if (user.emailVerified) {
      this.error('E-AUTH.EMAIL_ALREADY_VERIFIED');
    }

    const token = tokenUtils.generateToken();
    const hashedToken = tokenUtils.hashToken(token);

    await this.userRepository.createVerificationToken({
      userID: user.id,
      email: user.email,
      token: hashedToken,
      purpose: 'EMAIL_VERIFICATION',
    });

    await emailQueue.add('send-verification-email', {
      email: user.email,
      name: user.name,
      token: token,
      _meta: { requestId: reqID },
    });
  }

  async resendAdaptiveVerificationEmail(
    email: string,
    reqID: string
  ): Promise<void> {
    const user = await this.userGuardService.requireUser({ email });

    if (user.status !== 'LOCKED') {
      this.error('E-AUTH.ACCOUNT_LOCK_STATUS_CHECK');
    }

    const token = tokenUtils.generateToken();
    const hashedToken = tokenUtils.hashToken(token);

    await this.userRepository.createVerificationToken({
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
  }

  async verifyTfaLogin(
    challengeToken: string,
    tfaCode: string,
    ip: string
  ): Promise<{
    accessToken: string;
    refreshToken: string;
    refreshExpires: Date;
  }> {
    try {
      const payload = jwtUtils.verifyAccessToken(challengeToken);

      if (payload.token_type != 'temporary') {
        this.error('E-AUTH.INVALID_TOKEN');
      }

      const oldSession = await this.authRepository.findSessionBySessionId(
        payload.sid
      );

      if (!oldSession) {
        this.error('E-AUTH.SESSION_NOT_FOUND');
      }

      const userAuthRecord = await this.tfaRepository.findAuthenticatorByUserId(
        oldSession.userId
      );

      if (
        !userAuthRecord ||
        !userAuthRecord.active ||
        !userAuthRecord.encryptedTotpSecret
      ) {
        this.error('E-AUTH.AUTHENTICATOR_NOT_FOUND');
      }

      const decrypt = cryptoModel.decrypt(userAuthRecord.encryptedTotpSecret);

      const validate = verifyTotpToken(tfaCode, decrypt);

      if (!validate) {
        this.error('E-AUTH.INVALID_OTP');
      }

      await this.authRepository.deleteSession(oldSession.id);

      const refreshToken = cryptoModel.generateRefreshToken();
      const hashedRefreshToken = cryptoModel.hmacHash(refreshToken);
      const country = getCountryFromIp(ip);
      const session = await this.authRepository.createSession(
        oldSession.userId,
        hashedRefreshToken,
        {
          address: ip,
          country,
        }
      );

      await this.auditService.log({
        action: AuditAction.AUTH_LOGIN,
        actorId: oldSession.userId,
        actorIp: ip,
      });

      const accessToken = jwtUtils.signAccessToken(
        session.id,
        oldSession.user.role
      );

      return {
        accessToken,
        refreshToken,
        refreshExpires: session.expires,
      };
    } catch (err: unknown) {
      if (err instanceof AppError) {
        throw err;
      }
      const original: Error =
        err instanceof Error ? err : new Error(String(err));

      const unexpectedError = ErrorCodes.GENERAL.UNEXPECTED_ERROR;

      throw new AppError({
        message: unexpectedError.message,
        statusCode: unexpectedError.statusCode,
        isOperational: false,
        originalError: original,
        isUnExpectedError: true,
        code: unexpectedError.code,
        operation: 'AuthService.verifyTfaLogin',
      });
    }
  }

  async sessionRefresh(
    ip: string,
    refreshToken: string
  ): Promise<{
    accessToken: string;
    refreshToken: string;
    refreshExpires: Date;
  }> {
    if (!refreshToken) {
      this.error('E-AUTH.REFRESH_TOKEN_NOT_FOUND');
    }

    const oldHashedRefreshToken = cryptoModel.hmacHash(refreshToken);

    const oldSession = await this.authRepository.findSessionByToken(
      oldHashedRefreshToken
    );

    if (!oldSession) {
      this.error('E-AUTH.SESSION_NOT_FOUND');
    }

    const shouldInvalidate = isBefore(oldSession.expires, new Date());

    if (shouldInvalidate) {
      await this.authRepository.deleteSession(oldSession.id);
      this.error('E-AUTH.REFRESH_TOKEN_EXPIRED');
    }

    const newRefreshToken = cryptoModel.generateRefreshToken();
    const hashedRefreshToken = cryptoModel.hmacHash(newRefreshToken);

    const country = getCountryFromIp(ip);
    const session = await this.authRepository.createSession(
      oldSession.userId,
      hashedRefreshToken,
      {
        address: ip,
        country,
      }
    );

    const accessToken = jwtUtils.signAccessToken(
      session.id,
      oldSession.user.role
    );

    if (hashedRefreshToken === session.tokenHash) {
      const newSessionData = {
        sessionId: session.id,
        tokenHash: hashedRefreshToken,
        previousTokenHash: oldHashedRefreshToken,
        previousTokenConsumed: false,
        previousTokenGraceUntil: addSeconds(new Date(), 10),
        rotationCounter: oldSession.rotationCounter + 1,
      };

      const newSession =
        await this.authRepository.updateSession(newSessionData);

      if (!newSession) {
        this.error('E-AUTH.SESSION_NOT_FOUND');
      }

      return {
        accessToken,
        refreshToken: newRefreshToken,
        refreshExpires: newSession.expires,
      };
    } else if (
      hashedRefreshToken === session.previousTokenHash &&
      session.previousTokenGraceUntil
    ) {
      if (isAfter(new Date(), session.previousTokenGraceUntil)) {
        const newSessionData = {
          sessionId: session.id,
          tokenHash: hashedRefreshToken,
          previousTokenHash: oldHashedRefreshToken,
          previousTokenConsumed: true,
          previousTokenGraceUntil: addSeconds(new Date(), 10),
          rotationCounter: oldSession.rotationCounter + 1,
        };

        const newSession =
          await this.authRepository.updateSession(newSessionData);

        if (!newSession) {
          this.error('E-AUTH.SESSION_NOT_FOUND');
        }

        return {
          accessToken,
          refreshToken: newRefreshToken,
          refreshExpires: newSession.expires,
        };
      } else {
        await this.authRepository.deleteSession(oldSession.id);
        this.error('E-AUTH.REFRESH_TOKEN_NOT_FOUND');
      }
    } else {
      await this.authRepository.deleteSession(oldSession.id);
      this.error('E-AUTH.REFRESH_TOKEN_NOT_FOUND');
    }

    return this.error('E-AUTH.REFRESH_TOKEN_NOT_FOUND');
  }

  async listUserSessions(
    userId: string,
    currentSessionId: string
  ): Promise<SessionDataType[]> {
    const session = await this.authRepository.findSessionsByUserId(userId);

    const newSession: SessionDataType[] = [];

    if (session && session.length > 0) {
      session.forEach((session: Session) => {
        const result: string | null = (() => {
          if (session.userAgent) {
            const parser = new UAParser(session.userAgent);
            const result = parser.getResult();

            const browserName = result.browser.name || 'Unknown Browser';
            const osName = result.os.name || 'Unknown OS';

            return `${browserName} on ${osName}`;
          }
          return null;
        })();

        newSession.push({
          id: session.id,
          ipAddress: session.ipAddress,
          device: result,
          lastUsedAt: session.lastUsedAt,
          isCurrent: currentSessionId === session.id ? true : false,
        });
      });
    }
    return newSession;
  }

  async revokeSession(
    sessionIdToRevoke: string,
    requestingUserId: string
  ): Promise<void> {
    await this.authRepository.deleteSessionByIdAndUserId(
      sessionIdToRevoke,
      requestingUserId
    );
  }

  async revokeAllOtherSessions(
    userId: string,
    currentSessionId: string
  ): Promise<void> {
    await this.authRepository.deleteAllUserSessionsExceptCurrent(
      userId,
      currentSessionId
    );
  }

  async loginWithRecoveryCode(
    email: string,
    recoveryCode: string,
    ip: string
  ): Promise<{
    accessToken: string;
    refreshToken: string;
    refreshExpires: Date;
  }> {
    const user = await this.userGuardService.requireUser({ email });

    if (user.status === 'LOCKED' || user.status === 'TEMP_LOCKED') {
      throw new AppError({
        message: ErrorCodes.AUTH.FULL_VERIFICATION_REQUIRED.message,
        statusCode: ErrorCodes.AUTH.FULL_VERIFICATION_REQUIRED.statusCode,
        isOperational: true,
        code: ErrorCodes.AUTH.FULL_VERIFICATION_REQUIRED.code,
      });
    }

    const authenticator = await this.tfaRepository.findAuthenticatorByUserId(
      user.id
    );

    if (!authenticator || !authenticator.active) {
      this.error('E-AUTH.AUTHENTICATOR_NOT_FOUND');
    }

    let codeMatched = false;
    let matchedCodeHash = '';

    for (const hash of authenticator.hashedRecoveryCodes) {
      const match = await passwordUtils.comparePassword(recoveryCode, hash);
      if (match) {
        codeMatched = true;
        matchedCodeHash = hash;
        break;
      }
    }

    if (!codeMatched) {
      this.error('E-AUTH.INVALID_OTP');
    }

    const updatedCodes = authenticator.hashedRecoveryCodes.filter(
      (code) => code !== matchedCodeHash
    );

    await this.tfaRepository.updateRecoveryCodes(user.id, updatedCodes);

    const refreshToken = cryptoModel.generateRefreshToken();
    const hashedRefreshToken = cryptoModel.hmacHash(refreshToken);
    const country = getCountryFromIp(ip);

    const session = await this.authRepository.createSession(
      user.id,
      hashedRefreshToken,
      {
        address: ip,
        country,
      }
    );

    await this.auditService.log({
      action: AuditAction.AUTH_LOGIN,
      actorId: user.id,
      actorIp: ip,
    });

    const accessToken = jwtUtils.signAccessToken(session.id, user.role);

    return {
      accessToken,
      refreshToken,
      refreshExpires: session.expires,
    };
  }

  async handleSocialLogin(
    provider: string,
    profile: SocialProfile,
    ip: string
  ): Promise<{
    accessToken: string;
    refreshToken: string;
    refreshExpires: Date;
  }> {
    let user = await this.authRepository.findUserByProvider(
      provider,
      profile.providerAccountId
    );

    if (!user) {
      const existingUser = await this.userRepository.findFullUser({
        email: profile.email,
      });

      if (existingUser) {
        user = existingUser;
      } else {
        const newUser = await this.userRepository.createUser({
          email: profile.email,
          name: profile.name,
          emailVerified: new Date(),
        });

        // We need the full user object for subsequent operations
        const fullNewUser = await this.userRepository.findFullUser({
          userId: newUser.id,
        });

        if (!fullNewUser) {
          this.error('E-USER.USER_NOT_FOUND');
        }
        user = fullNewUser;

        await this.auditService.log({
          action: AuditAction.AUTH_REGISTER,
          actorId: user.id,
          actorIp: ip,
          details: { provider },
        });
      }

      await this.authRepository.createAccount({
        userId: user.id,
        provider,
        type: 'oauth',
        providerAccountId: profile.providerAccountId,
      });
    }

    if (user.status === 'LOCKED' || user.status === 'DISABLED') {
      throw new AppError({
        message: ErrorCodes.GENERAL.FORBIDDEN.message,
        statusCode: ErrorCodes.GENERAL.FORBIDDEN.statusCode,
        isOperational: true,
        code: ErrorCodes.GENERAL.FORBIDDEN.code,
      });
    }

    const refreshToken = cryptoModel.generateRefreshToken();
    const hashedRefreshToken = cryptoModel.hmacHash(refreshToken);
    const country = getCountryFromIp(ip);

    const session = await this.authRepository.createSession(
      user.id,
      hashedRefreshToken,
      {
        address: ip,
        country,
      }
    );

    await this.auditService.log({
      action: AuditAction.AUTH_LOGIN,
      actorId: user.id,
      actorIp: ip,
      details: { provider },
    });

    const accessToken = jwtUtils.signAccessToken(session.id, user.role);

    return {
      accessToken,
      refreshToken,
      refreshExpires: session.expires,
    };
  }

  async requestMagicLink(email: string, reqID: string): Promise<void> {
    let user = await this.userRepository.findFullUser({ email });

    if (!user) {
      const newUser = await this.userRepository.createUser({
        email,
        emailVerified: new Date(),
      });

      user = await this.userRepository.findFullUser({ userId: newUser.id });

      if (user) {
        await this.auditService.log({
          action: AuditAction.AUTH_REGISTER,
          actorId: user.id,
          requestId: reqID,
          details: { method: 'magic-link' },
        });
      }
    }

    if (!user) {
      this.error('E-USER.USER_NOT_FOUND');
    }

    const token = tokenUtils.generateToken();
    const hashedToken = tokenUtils.hashToken(token);

    await this.userRepository.createVerificationToken({
      userID: user.id,
      email: user.email,
      token: hashedToken,
      purpose: 'MAGIC_LOGIN',
    });

    await emailQueue.add('send-magic-link', {
      email: user.email,
      token,
      _meta: { requestId: reqID },
    });
  }

  async verifyMagicLink(
    token: string,
    ip: string
  ): Promise<{
    accessToken: string;
    refreshToken: string;
    refreshExpires: Date;
  }> {
    const hashedToken = tokenUtils.hashToken(token);

    const { user } = await this.userRepository.findAndDeleteToken(hashedToken, [
      'MAGIC_LOGIN',
    ]);

    if (user.status === 'LOCKED' || user.status === 'DISABLED') {
      throw new AppError({
        message: ErrorCodes.GENERAL.FORBIDDEN.message,
        statusCode: ErrorCodes.GENERAL.FORBIDDEN.statusCode,
        isOperational: true,
        code: ErrorCodes.GENERAL.FORBIDDEN.code,
      });
    }

    const refreshToken = cryptoModel.generateRefreshToken();
    const hashedRefreshToken = cryptoModel.hmacHash(refreshToken);
    const country = getCountryFromIp(ip);

    const session = await this.authRepository.createSession(
      user.id,
      hashedRefreshToken,
      {
        address: ip,
        country,
      }
    );

    await this.auditService.log({
      action: AuditAction.AUTH_LOGIN,
      actorId: user.id,
      actorIp: ip,
      details: { method: 'magic-link' },
    });

    const accessToken = jwtUtils.signAccessToken(session.id, user.role);

    return {
      accessToken,
      refreshToken,
      refreshExpires: session.expires,
    };
  }
}

export { AuthService };
