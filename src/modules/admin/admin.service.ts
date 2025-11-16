import { adminRepository } from '@/modules/admin/admin.repository';
import type {
  ListUsersResponseData,
  QueryOptions,
} from '@/modules/admin/admin.types';

const listUsers = async (
  query: QueryOptions = {}
): Promise<ListUsersResponseData> => {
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
};

export { listUsers };
