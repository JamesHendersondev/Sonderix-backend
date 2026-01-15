import { inject, singleton } from 'tsyringe';

import { CacheInvalidationRepository } from '@/modules/cache/cache-invalidation.repository';
import type { authRecord, CreateTotpAuth } from '@/modules/tfa/tfa.types';
import { CacheService } from '@/shared/services/cache.service';
import type { PrismaTransactionClient } from '@/shared/utils/base-repository';
import { BaseRepository } from '@/shared/utils/base-repository';

@singleton()
class TfaRepository extends BaseRepository {
  public constructor(
    @inject(CacheService) private readonly cacheService: CacheService,
    @inject(CacheInvalidationRepository)
    private readonly invalidationRepo: CacheInvalidationRepository
  ) {
    super();
  }

  private async invalidateUserCache(
    userId: string,
    email: string,
    tx?: PrismaTransactionClient
  ): Promise<void> {
    const keys = [`user:id:${userId}`, `user:email:${email}`];
    await Promise.all(keys.map(async (key) => this.cacheService.delete(key)));
    await this.invalidationRepo.createEvent(keys, tx || this.prisma);
  }

  async createTotpAuthenticator(data: CreateTotpAuth): Promise<authRecord> {
    return this.execute('Creating an TOTP authenticator', async () => {
      const user = await this.prisma.user.findUnique({
        where: { id: data.userID },
        select: { email: true },
      });

      if (!user) {
        throw new Error('User not found');
      }

      return await this.prisma.$transaction(async (tx) => {
        const auth = await tx.authenticator.upsert({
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

        await this.invalidateUserCache(data.userID, user.email, tx);

        return auth;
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
      const user = await this.prisma.user.findUnique({
        where: { id: userID },
        select: { email: true },
      });

      if (!user) return null;

      return await this.prisma.$transaction(async (tx) => {
        const auth = await tx.authenticator.update({
          where: { userId: userID },
          data: {
            active: true,
            hashedRecoveryCodes: hashedRecoveryCodes,
          },
        });

        await this.invalidateUserCache(userID, user.email, tx);

        return auth;
      });
    });
  }

  async deleteAuthenticator(userId: string): Promise<void> {
    return this.execute('Deleting Authenticator', async () => {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { email: true },
      });

      if (!user) return;

      await this.prisma.$transaction(async (tx) => {
        await tx.authenticator.delete({
          where: { userId },
        });

        await this.invalidateUserCache(userId, user.email, tx);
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
