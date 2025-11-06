import prisma from '@/lib/prisma';
import { BaseRepository } from '@/shared/utils/base-repository';
import { authRecord, CreateTotpAuth, EmailOrID } from '@/modules/tfa/tfa.types';
import AppError from '@/shared/utils/api-error';
import ErrorCodes from '@/shared/constants/error-codes';

class TfaRepository extends BaseRepository {
  public constructor() {
    super(prisma);
  }

  async isTwoFactorEnabled(data: EmailOrID): Promise<boolean> {
    const userID =
      data.userID ??
      (
        await this.prisma.user.findUnique({
          where: { email: data.email },
          select: { id: true },
        })
      )?.id;

    if (!userID) {
      throw new AppError({
        message: ErrorCodes.USER.USER_NOT_FOUND.message,
        statusCode: ErrorCodes.USER.USER_NOT_FOUND.statusCode,
        isOperational: true,
        isUnExpectedError: false,
        code: ErrorCodes.USER.USER_NOT_FOUND.code,
      });
    }

    const authenticator = await this.prisma.authenticator.findUnique({
      where: { userId: userID },
    });

    return Boolean(authenticator);
  }

  async createTotpAuthenticator(data: CreateTotpAuth): Promise<authRecord> {
    return await this.prisma.authenticator.upsert({
      where: {
        userId: data.userID,
      },
      update: {
        encryptedTotpSecret: data.encryptedTotpSecret,
        active: false,
      },
      create: {
        userId: data.userID,
        encryptedTotpSecret: data.encryptedTotpSecret,
        active: false,
      },
    });
  }

  async findAuthenticatorByUserId(userID: string): Promise<authRecord | null> {
    return await this.prisma.authenticator.findUnique({
      where: { userId: userID },
    });
  }

  async activateAuthenticator(
    userID: string,
    hashedRecoveryCodes: string[]
  ): Promise<authRecord | null> {
    return await prisma.authenticator.update({
      where: { userId: userID },
      data: {
        active: true,
        hashedRecoveryCodes: hashedRecoveryCodes,
      },
    });
  }
}

export const tfaRepository = new TfaRepository();
