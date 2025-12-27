import type { Role, User } from '@prisma/client';

export type QueryOptions = {
  page?: number;
  limit?: number;
  role?: Role;
  search?: string;
  sortBy?: 'name' | 'email' | 'role' | 'createdAt';
  sortOrder?: 'asc' | 'desc';
};

export type RepositoryUserResult = {
  users: User[];
  total: number;
  page: number;
  limit: number;
};
