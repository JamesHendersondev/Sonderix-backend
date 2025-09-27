import { fetchUsers } from './admin.repository';
import { ListUsersResponse, QueryOptions } from './admin.types';

const listUsers = async (
  query: QueryOptions = {}
): Promise<ListUsersResponse> => {
  const normalizedQuery: QueryOptions = { ...query };
  const { users, total, page, limit } = await fetchUsers(normalizedQuery);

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
