import { User } from '@prisma/client';
import { fetchUsers } from './admin.repository';
import { QueryOptions } from './admin.types';

const listUsers = async (query: QueryOptions): Promise<User[]> => {
  const users: User[] = await fetchUsers(query ? query : {});
  return users;
};

export { listUsers };
