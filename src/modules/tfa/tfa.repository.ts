import { singleton } from 'tsyringe';

import type { authRecord, CreateTotpAuth } from '@/modules/tfa/tfa.types';
import { BaseRepository } from '@/shared/utils/base-repository';

@singleton()
class TfaRepository extends BaseRepository {
  public constructor() {
    super();
  }
  async createTotpAuthenticator(data: CreateTotpAuth): Promise<authRecord> {
    return this.execute('Creating an TOTP authenticator', async () => {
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
    });
  }

  async findAuthenticatorByUserId(userID: string): Promise<authRecord | null> {
    return this.execute('Finding authenticator By ID', async () => {
      return await this.prisma.authenticator.findUnique({
        where: { userId: userID },
      });
    });
  }

  async activateAuthenticator(
    userID: string,
    hashedRecoveryCodes: string[]
  ): Promise<authRecord | null> {
    return this.execute('Activating Authenticator', async () => {
      return await this.prisma.authenticator.update({
        where: { userId: userID },
        data: {
          active: true,
          hashedRecoveryCodes: hashedRecoveryCodes,
        },
      });
    });
  }

  async deleteAuthenticator(userId: string): Promise<void> {
    return this.execute('Deleting Authenticator', async () => {
      await this.prisma.authenticator.delete({
        where: { userId },
      });
    });
  }

  async updateRecoveryCodes(
    userId: string,
    hashedCodes: string[]
  ): Promise<void> {
    return this.execute('Updating Recovery Codes', async () => {
      await this.prisma.authenticator.update({
        where: { userId },
        data: {
          hashedRecoveryCodes: hashedCodes,
        },
      });
    });
  }
}

export { TfaRepository };
