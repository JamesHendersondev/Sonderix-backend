import ErrorCodes from '@/shared/constants/error-codes';
import { QueryOptions } from './admin.types';
import AppError from '@/shared/utils/api-error';
import prisma from '@/lib/prisma';
import { Prisma as prismaTypes } from '@prisma/client';
import { User } from '@prisma/client';

const fetchUsers = async (query: QueryOptions): Promise<User[]> => {
  try {
    if (!query.page) {
      query.page = 1;
    }

    const prismaOptions: prismaTypes.UserFindManyArgs = { where: {} };

    const skip = ((query.page ?? 1) - 1) * (query.limit ?? 10);
    const take = query.limit ?? 10;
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
