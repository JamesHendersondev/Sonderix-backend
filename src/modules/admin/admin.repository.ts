import {
  QueryOptions,
  RepositoryUserResult,
} from '@/modules/admin/admin.types';
import prisma from '@/lib/prisma';
import { BaseRepository } from '@/shared/utils/base-repository';
import { Prisma as prismaTypes } from '@prisma/client';

class AdminRepository extends BaseRepository {
  public constructor() {
    super(prisma);
  }

  private coercePositiveInt(value: unknown, fallback: number): number {
    if (typeof value === 'number' && Number.isInteger(value) && value > 0) {
      return value;
    }

    if (typeof value === 'string') {
      const parsed = Number.parseInt(value, 10);
      if (Number.isInteger(parsed) && parsed > 0) {
        return parsed;
      }
    }

    return fallback;
  }

  private buildUserWhereClause(
    query: QueryOptions
  ): prismaTypes.UserWhereInput {
    const where: prismaTypes.UserWhereInput = {};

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
      const page = this.coercePositiveInt(query.page, 1);
      const limit = this.coercePositiveInt(query.limit, 10);

      query.page = page;
      query.limit = limit;

      const where = this.buildUserWhereClause(query);

      const orderByField = query.sortBy ?? 'createdAt';
      const orderByDirection = query.sortOrder ?? 'desc';
      const orderBy = {
        [orderByField]: orderByDirection,
      } as prismaTypes.UserOrderByWithRelationInput;

      const skip = (page - 1) * limit;
      const take = limit;

      const [total, users] = await this.prisma.$transaction([
        this.prisma.user.count({ where }),
        this.prisma.user.findMany({
          where,
          skip,
          take,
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
}

export const adminRepository = new AdminRepository();
