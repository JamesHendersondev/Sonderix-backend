import type { Prisma, User } from '@prisma/client';
import { singleton } from 'tsyringe';

import type {
  QueryOptions,
  RepositoryUserResult,
} from '@/modules/admin/admin.types';
import { BaseRepository } from '@/shared/utils/base-repository';

@singleton()
class AdminRepository extends BaseRepository {
  public constructor() {
    super();
  }

  private buildUserWhereClause(query: QueryOptions): Prisma.UserWhereInput {
    const where: Prisma.UserWhereInput = {};

    if (query.role) {
      where.role = query.role;
    }

    const searchTerm = query.search?.trim();
    if (searchTerm) {
      where.OR = [
        { name: { contains: searchTerm, mode: 'insensitive' } },
        { email: { contains: searchTerm, mode: 'insensitive' } },
      ];
    }

    return where;
  }

  async fetchUsers(query: QueryOptions): Promise<RepositoryUserResult> {
    return this.execute('Fetch Users', async () => {
      const page = parseInt(String(query.page ?? 1), 10);
      const limit = parseInt(String(query.limit ?? 10), 10);

      const where = this.buildUserWhereClause(query);

      const orderByField = query.sortBy ?? 'createdAt';
      const orderByDirection = query.sortOrder ?? 'desc';

      const orderBy = {
        [orderByField]: orderByDirection,
      } as Prisma.UserOrderByWithRelationInput;

      const skip = (page - 1) * limit;

      const [total, users] = await this.prisma.$transaction([
        this.prisma.user.count({ where }),
        this.prisma.user.findMany({
          where,
          skip,
          take: limit,
          orderBy,
        }),
      ]);

      return {
        users,
        total,
        page,
        limit,
      };
    });
  }

  async findUserById(userId: string): Promise<User | null> {
    return this.execute('Find User By ID', async () => {
      return this.prisma.user.findUnique({
        where: { id: userId },
        include: {
          subscription: true,
          authenticator: true,
        },
      });
    });
  }

  async countAdmins(): Promise<number> {
    return this.execute('Count Admins', async () => {
      return this.prisma.user.count({
        where: { role: 'ADMIN' },
      });
    });
  }

  async updateUser(
    userId: string,
    data: Prisma.UserUpdateInput
  ): Promise<User> {
    return this.execute('Update User', async () => {
      return this.prisma.user.update({
        where: { id: userId },
        data,
      });
    });
  }

  async unlockUser(userId: string): Promise<void> {
    return this.execute('Unlock User', async () => {
      await this.prisma.user.update({
        where: { id: userId },
        data: {
          status: 'ACTIVE',
          failedLoginAttempts: 0,
          failedLoginTry: 0,
          lastFailedLoginAt: null,
          statusChangeTime: new Date(),
        },
      });
    });
  }

  async verifyUser(userId: string): Promise<void> {
    return this.execute('Verify User', async () => {
      await this.prisma.user.update({
        where: { id: userId },
        data: {
          emailVerified: new Date(),
          unconfirmedEmail: null,
        },
      });
    });
  }

  async deleteUserCascade(userId: string): Promise<void> {
    return this.execute('Delete User Cascade', async () => {
      await this.prisma.$transaction(async (tx) => {
        await tx.session.deleteMany({ where: { userId } });
        await tx.verificationToken.deleteMany({
          where: { identifier: userId },
        });
        await tx.authenticator.deleteMany({ where: { userId } });
        await tx.subscription.deleteMany({ where: { userId } });
        await tx.user.delete({ where: { id: userId } });
      });
    });
  }
}

export { AdminRepository };
