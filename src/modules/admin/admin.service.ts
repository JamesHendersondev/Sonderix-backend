import { adminRepository } from '@/modules/admin/admin.repository';
import type { QueryOptions } from '@/modules/admin/admin.types';
import type { ListUsersResponseDataType } from '@/modules/types/response.type';
import { BaseService } from '@/shared/utils/base-service';

class AdminService extends BaseService {
  // eslint-disable-next-line @typescript-eslint/no-useless-constructor
  constructor() {
    super();
  }

  async listUsers(
    query: QueryOptions = {}
  ): Promise<ListUsersResponseDataType> {
    const normalizedQuery: QueryOptions = { ...query };
    const { users, total, page, limit } =
      await adminRepository.fetchUsers(normalizedQuery);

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

const adminService = new AdminService();

export { adminService };
