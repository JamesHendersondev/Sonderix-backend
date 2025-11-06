import prisma from '@/lib/prisma';
import { BaseRepository } from '@/shared/utils/base-repository';
import { authRecord, CreateTotpAuth, EmailOrID } from '@/modules/tfa/tfa.types';

class TfaRepository extends BaseRepository {
  public constructor() {
    super(prisma);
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
