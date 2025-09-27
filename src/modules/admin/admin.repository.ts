import ErrorCodes from '@/shared/constants/error-codes';
import { QueryOptions } from './admin.types';
import AppError from '@/shared/utils/api-error';
import prisma from '@/lib/prisma';
import { Prisma as prismaTypes } from '@prisma/client';
import { User } from '@prisma/client';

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

const fetchUsers = async (query: QueryOptions): Promise<User[]> => {
  try {
    const page = coercePositiveInt(query.page, 1);
    const limit = coercePositiveInt(query.limit, 10);

    query.page = page;
    query.limit = limit;

    const prismaOptions: prismaTypes.UserFindManyArgs = { where: {} };

    const skip = (page - 1) * limit;
    const take = limit;
    prismaOptions.skip = skip;
    prismaOptions.take = take;

    if (query.role) {
      prismaOptions.where = { role: query.role };
    }

    if (query.search) {
      prismaOptions.where = {
        OR: [
          { name: { contains: query.search, mode: 'insensitive' } },
          { email: { contains: query.search, mode: 'insensitive' } },
        ],
      };
    }

    if (query.sortBy) {
      prismaOptions.orderBy = {
        [query.sortBy ?? 'createdAt']: query.sortOrder ?? 'desc',
      };
    }

    const users = await prisma.user.findMany(prismaOptions);
    return users;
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
      operation: 'function/method name',
    });
  }
};

export { fetchUsers };
