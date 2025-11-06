import emailQueue from '@/lib/queue';
import * as authCache from '@/modules/auth/auth.cache';
import { RegisterUserData, SanitizedUser } from '@/modules/auth/auth.types';
import { tfaRepository } from '@/modules/tfa/tfa.repository';
import { userRepository } from '@/modules/users/users.repository';
import ErrorCodes from '@/shared/constants/error-codes';
import AppError from '@/shared/utils/api-error';
import * as cryptoModel from '@/shared/utils/crypto';
import * as jwtUtils from '@/shared/utils/jwt';
import * as passwordUtils from '@/shared/utils/password';
import * as tokenUtils from '@/shared/utils/verification-token';
import { Session } from '@prisma/client';
import { addSeconds, isAfter, isBefore } from 'date-fns';
import { UAParser } from 'ua-parser-js';
import { verifyTotpToken } from '@/modules/tfa/tfa.util';
import { authRepository } from '@/modules/auth/auth.repository';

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

  const token = tokenUtils.generateToken();
  const hashedToken = tokenUtils.hashToken(token);
  const verificationExpires = new Date(Date.now() + 1000 * 60 * 60 * 24);

  const user = await userRepository.createUserWithVerificationToken({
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
  });

  return user;
};

type LoginSuccessResult =
  | {
      tfaRequired: false;
      accessToken: string;
      refreshToken: string;
      refreshExpires: Date;
    }
  | {
      tfaRequired: true;
      challengeToken: string;
    };

const loginUser = async (
  email: string,
  password: string
): Promise<LoginSuccessResult> => {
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

  const authenticator = await tfaRepository.findAuthenticatorByUserId(user.id);
  const hasActiveTfa = authenticator?.active === true;

  const refreshToken = cryptoModel.generateRefreshToken();
  const hashedRefreshToken = cryptoModel.hmacHash(refreshToken);
  const session = await authRepository.createSession(
    user.id,
    hashedRefreshToken
  );

  if (!hasActiveTfa) {
    const accessToken = jwtUtils.signAccessToken(session.id, user.role);
    return {
      tfaRequired: false,
      accessToken,
      refreshToken,
      refreshExpires: session.expires,
    };
  }

  const challengeToken = jwtUtils.signAccessToken(
    session.id,
    user.role,
    'temporary'
  );

  return {
    tfaRequired: true,
    challengeToken,
  };
};

const loginOut = async (userId: string, sessionId: string): Promise<void> => {
  const session = await authRepository.findSessionBySessionId(sessionId);
  if (!session || session.userId !== userId) {
    throw new AppError({
      message: ErrorCodes.AUTH.SESSION_NOT_FOUND.message,
      statusCode: ErrorCodes.AUTH.SESSION_NOT_FOUND.statusCode,
      isOperational: true,
      code: ErrorCodes.AUTH.SESSION_NOT_FOUND.code,
    });
  }
  await authRepository.deleteSession(session.id);
  await authCache.clearSessionCache(session.id);
};

const verifyEmail = async (token: string): Promise<void> => {
  const hashedToken = tokenUtils.hashToken(token);
  const { userId, purpose, unconfirmedEmail } =
    await userRepository.findAndDeleteToken(hashedToken, [
      'EMAIL_VERIFICATION',
      'EMAIL_CHANGE_VERIFICATION',
    ]);

  if (purpose === 'EMAIL_CHANGE_VERIFICATION') {
    if (!unconfirmedEmail) {
      throw new AppError({
        message: ErrorCodes.USER.NEW_EMAIL_NOT_FOUND.message,
        statusCode: ErrorCodes.USER.NEW_EMAIL_NOT_FOUND.statusCode,
        code: ErrorCodes.USER.NEW_EMAIL_NOT_FOUND.code,
        isOperational: true,
      });
    }

    await userRepository.updateEmail(userId, unconfirmedEmail);
  }

  if (purpose === 'EMAIL_VERIFICATION') {
    await userRepository.updateVerificationState(userId);
  }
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

const verifyTfaLogin = async (
  challengeToken: string,
  tfaCode: string
): Promise<{
  accessToken: string;
  refreshToken: string;
  refreshExpires: Date;
}> => {
  try {
    const payload = jwtUtils.verifyAccessToken(challengeToken);

    if (payload.token_type != 'temporary') {
      throw new AppError({
        message: ErrorCodes.AUTH.INVALID_TOKEN.message,
        statusCode: ErrorCodes.AUTH.INVALID_TOKEN.statusCode,
        isOperational: true,
        code: ErrorCodes.AUTH.INVALID_TOKEN.code,
      });
    }

    const oldSession = await authRepository.findSessionBySessionId(payload.sid);

    if (!oldSession) {
      throw new AppError({
        message: ErrorCodes.AUTH.SESSION_NOT_FOUND.message,
        statusCode: ErrorCodes.AUTH.SESSION_NOT_FOUND.statusCode,
        isOperational: true,
        code: ErrorCodes.AUTH.SESSION_NOT_FOUND.code,
      });
    }

    const userAuthRecord = await tfaRepository.findAuthenticatorByUserId(
      oldSession.userId
    );

    if (
      !userAuthRecord ||
      !userAuthRecord.active ||
      !userAuthRecord.encryptedTotpSecret
    ) {
      throw new AppError({
        message: ErrorCodes.AUTH.AUTHENTICATOR_NOT_FOUND.message,
        statusCode: ErrorCodes.AUTH.AUTHENTICATOR_NOT_FOUND.statusCode,
        isOperational: true,
        code: ErrorCodes.AUTH.AUTHENTICATOR_NOT_FOUND.code,
      });
    }

    const decrypt = await cryptoModel.decrypt(
      userAuthRecord.encryptedTotpSecret
    );

    const validate = verifyTotpToken(tfaCode, decrypt);

    if (!validate) {
      throw new AppError({
        message: ErrorCodes.AUTH.INVALID_OTP.message,
        statusCode: ErrorCodes.AUTH.INVALID_OTP.statusCode,
        isOperational: true,
        code: ErrorCodes.AUTH.INVALID_OTP.code,
      });
    }

    await authRepository.deleteSession(oldSession.id);

    const refreshToken = cryptoModel.generateRefreshToken();
    const hashedRefreshToken = cryptoModel.hmacHash(refreshToken);
    const session = await authRepository.createSession(
      oldSession.userId,
      hashedRefreshToken
    );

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
    const original = err instanceof Error ? err : new Error(String(err));
    throw new AppError({
      message: ErrorCodes.GENERAL.UNEXPECTED_ERROR.message,
      statusCode: ErrorCodes.GENERAL.UNEXPECTED_ERROR.statusCode,
      isOperational: false,
      originalError: original,
      isUnExpectedError: true,
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
      operation: 'function/method name',
    });
  }
};

const sessionRefresh = async (
  refreshToken?: string
): Promise<{
  accessToken: string;
  refreshToken: string;
  refreshExpires: Date;
}> => {
  if (!refreshToken) {
    throw new AppError({
      message: ErrorCodes.AUTH.REFRESH_TOKEN_NOT_FOUND.message,
      statusCode: ErrorCodes.AUTH.REFRESH_TOKEN_NOT_FOUND.statusCode,
      isOperational: true,
      code: ErrorCodes.AUTH.REFRESH_TOKEN_NOT_FOUND.code,
    });
  }

  const oldHashedRefreshToken = cryptoModel.hmacHash(refreshToken);

  const oldSession = await authRepository.findSessionByToken(
    oldHashedRefreshToken
  );

  if (!oldSession) {
    throw new AppError({
      message: ErrorCodes.AUTH.SESSION_NOT_FOUND.message,
      statusCode: ErrorCodes.AUTH.SESSION_NOT_FOUND.statusCode,
      isOperational: true,
      code: ErrorCodes.AUTH.SESSION_NOT_FOUND.code,
    });
  }

  const shouldInvalidate = isBefore(oldSession.expires, new Date());

  if (shouldInvalidate) {
    await authRepository.deleteSession(oldSession.id);
    throw new AppError({
      message: ErrorCodes.AUTH.REFRESH_TOKEN_EXPIRED.message,
      statusCode: ErrorCodes.AUTH.REFRESH_TOKEN_EXPIRED.statusCode,
      isOperational: true,
      code: ErrorCodes.AUTH.REFRESH_TOKEN_EXPIRED.code,
    });
  }

  const newRefreshToken = cryptoModel.generateRefreshToken();
  const hashedRefreshToken = cryptoModel.hmacHash(newRefreshToken);

  const session = await authRepository.createSession(
    oldSession.userId,
    hashedRefreshToken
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

    const newSession = await authRepository.updateSession(newSessionData);

    if (!newSession) {
      throw new AppError({
        message: ErrorCodes.AUTH.SESSION_NOT_FOUND.message,
        statusCode: ErrorCodes.AUTH.SESSION_NOT_FOUND.statusCode,
        isOperational: true,
        code: ErrorCodes.AUTH.SESSION_NOT_FOUND.code,
      });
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

      const newSession = await authRepository.updateSession(newSessionData);

      if (!newSession) {
        throw new AppError({
          message: ErrorCodes.AUTH.SESSION_NOT_FOUND.message,
          statusCode: ErrorCodes.AUTH.SESSION_NOT_FOUND.statusCode,
          isOperational: true,
          code: ErrorCodes.AUTH.SESSION_NOT_FOUND.code,
        });
      }

      return {
        accessToken,
        refreshToken: newRefreshToken,
        refreshExpires: newSession.expires,
      };
    } else {
      await authRepository.deleteSession(oldSession.id);
      throw new AppError({
        message: ErrorCodes.AUTH.REFRESH_TOKEN_NOT_FOUND.message,
        statusCode: ErrorCodes.AUTH.REFRESH_TOKEN_NOT_FOUND.statusCode,
        isOperational: true,
        code: ErrorCodes.AUTH.REFRESH_TOKEN_NOT_FOUND.code,
      });
    }
  } else {
    await authRepository.deleteSession(oldSession.id);
    throw new AppError({
      message: ErrorCodes.AUTH.REFRESH_TOKEN_NOT_FOUND.message,
      statusCode: ErrorCodes.AUTH.REFRESH_TOKEN_NOT_FOUND.statusCode,
      isOperational: true,
      code: ErrorCodes.AUTH.REFRESH_TOKEN_NOT_FOUND.code,
    });
  }
};

type parsedUserSessions = {
  id: string;
  ipAddress: string | null;
  device: string | null;
  lastUsedAt: Date;
  isCurrent: boolean;
};

const listUserSessions = async (
  userId: string,
  currentSessionId: string
): Promise<parsedUserSessions[] | []> => {
  const session = await authRepository.findSessionsByUserId(userId);

  const newSession: parsedUserSessions[] = [];

  if (session && session.length > 0) {
    session.forEach(async (session: Session) => {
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
        lastUsedAt: session.last_used_at,
        isCurrent: currentSessionId === session.id ? true : false,
      });
    });
  }
  return newSession;
};

const revokeSession = async (
  sessionIdToRevoke: string,
  requestingUserId: string
): Promise<void> => {
  authRepository.deleteSessionByIdAndUserId(
    sessionIdToRevoke,
    requestingUserId
  );
};

const revokeAllOtherSessions = async (
  userId: string,
  currentSessionId: string
): Promise<void> => {
  authRepository.deleteAllUserSessionsExceptCurrent(userId, currentSessionId);
};

export {
  listUserSessions,
  loginOut,
  loginUser,
  registerUser,
  resendVerificationEmail,
  revokeAllOtherSessions,
  revokeSession,
  sessionRefresh,
  verifyEmail,
  verifyTfaLogin,
};
