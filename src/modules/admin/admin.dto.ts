import { z } from 'zod';
import { Role } from '@prisma/client';

const firstOrEmpty = (val: unknown) => {
  if (Array.isArray(val)) return val[0];
  if (val == null || val === '') return undefined;
  return String(val);
};

const userQuerySchema = z.object({
  query: z.object({
    page: z
      .preprocess(
        (v) => (Array.isArray(v) ? v[0] : v),
        z.coerce.number().int().positive()
      )
      .default(1),
    limit: z
      .preprocess(
        (v) => (Array.isArray(v) ? v[0] : v),
        z.coerce.number().int().positive()
      )
      .default(10),
    role: z.preprocess(firstOrEmpty, z.nativeEnum(Role).optional()),
    search: z.preprocess(firstOrEmpty, z.string().trim().optional()),
    sortBy: z.preprocess(
      firstOrEmpty,
      z.enum(['name', 'email', 'role', 'createdAt']).optional()
    ),
    sortOrder: z.preprocess(
      firstOrEmpty,
      z.enum(['asc', 'desc']).default('desc')
    ),
  }),
});

export type UserQueryInput = z.infer<typeof userQuerySchema>;

export { userQuerySchema };
