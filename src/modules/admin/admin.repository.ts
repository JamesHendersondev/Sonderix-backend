import ErrorCodes from '@/shared/constants/error-codes';
import {
  QueryOptions,
  RepositoryUserResult,
} from '@/modules/admin/admin.types';
import AppError from '@/shared/utils/api-error';
import prisma from '@/lib/prisma';
import { Prisma as prismaTypes } from '@prisma/client';

const coercePositiveInt = (value: unknown, fallback: number): number => {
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
};

const buildUserWhereClause = (
  query: QueryOptions
): prismaTypes.UserWhereInput => {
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
};

const fetchUsers = async (
  query: QueryOptions
): Promise<RepositoryUserResult> => {
  try {
    const page = coercePositiveInt(query.page, 1);
    const limit = coercePositiveInt(query.limit, 10);

    query.page = page;
    query.limit = limit;

    const where = buildUserWhereClause(query);

    const orderByField = query.sortBy ?? 'createdAt';
    const orderByDirection = query.sortOrder ?? 'desc';
    const orderBy = {
      [orderByField]: orderByDirection,
    } as prismaTypes.UserOrderByWithRelationInput;

    const skip = (page - 1) * limit;
    const take = limit;

    const [total, users] = await prisma.$transaction([
      prisma.user.count({ where }),
      prisma.user.findMany({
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
  } catch (err: unknown) {
    if (err instanceof AppError) {
      throw err;
    }
    const original = err instanceof Error ? err : new Error(String(err));
    throw new AppError({
      message: ErrorCodes.GENERAL.UNEXPECTED_ERROR.message,
      statusCode: ErrorCodes.GENERAL.UNEXPECTED_ERROR.statusCode,
      isOperational: false,
      originalError: original,
      isUnExpectedError: true,
      code: ErrorCodes.GENERAL.UNEXPECTED_ERROR.code,
      operation: 'fetchUsers',
    });
  }
};

export { fetchUsers };
