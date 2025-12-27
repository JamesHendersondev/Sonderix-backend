import { inject, injectable } from 'tsyringe';

import { AdminRepository } from '@/modules/admin/admin.repository';
import type { QueryOptions } from '@/modules/admin/admin.types';
import type { ListUsersResponseDataType } from '@/modules/types/response.type';
import { BaseService } from '@/shared/utils/base-service';

@injectable()
class AdminService extends BaseService {
  constructor(
    @inject(AdminRepository) private readonly adminRepository: AdminRepository
  ) {
    super();
  }

  async listUsers(
    query: QueryOptions = {}
  ): Promise<ListUsersResponseDataType> {
    const normalizedQuery: QueryOptions = { ...query };
    const { users, total, page, limit } =
      await this.adminRepository.fetchUsers(normalizedQuery);

    const totalPages = limit > 0 ? Math.ceil(total / limit) : 0;

    return {
      data: users,
      pagination: {
        totalUsers: total,
        totalPages,
        currentPage: page,
        limit,
      },
    };
  }
}

export { AdminService };
