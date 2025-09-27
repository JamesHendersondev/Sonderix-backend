import { Role } from '@prisma/client';

export type QueryOptions = {
  page?: number;
  limit?: number;
  role?: Role;
  search?: string;
  sortBy?: 'name' | 'email' | 'role' | 'createdAt';
  sortOrder?: 'asc' | 'desc';
};
