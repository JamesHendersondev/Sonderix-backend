import { Role } from '@prisma/client';
import { z } from 'zod';

import { registry } from '@/lib/openapi-registry';

/**
 * @openapi
 * components:
 *   schemas:
 *     AdminListUsersQuery:
 *       type: object
 *       properties:
 *         page:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *           description: Page number to retrieve.
 *         limit:
 *           type: integer
 *           minimum: 1
 *           default: 10
 *           description: Max number of results per page.
 *         role:
 *           type: string
 *           enum:
 *             - ADMIN
 *             - MEMBER
 *           description: Filter by user role.
 *         search:
 *           type: string
 *           description: Search term applied to name or email.
 *         sortBy:
 *           type: string
 *           enum:
 *             - name
 *             - email
 *             - role
 *             - createdAt
 *           description: Field to sort users by.
 *         sortOrder:
 *           type: string
 *           enum:
 *             - asc
 *             - desc
 *           default: desc
 *           description: Sorting direction.
 */

const takeFirst = (val: unknown): unknown => {
  return Array.isArray(val) ? (val[0] as unknown) : val;
};

const firstStringOrUndefined = (val: unknown): string | undefined => {
  const firstVal = takeFirst(val);

  if (
    typeof firstVal === 'string' ||
    typeof firstVal === 'number' ||
    typeof firstVal === 'boolean'
  ) {
    const strVal = String(firstVal);
    return strVal === '' ? undefined : strVal;
  }

  return undefined;
};

const userQuerySchema = z.object({
  query: z.object({
    page: z
      .preprocess(takeFirst, z.coerce.number().int().positive())
      .default(1),
    limit: z
      .preprocess(takeFirst, z.coerce.number().int().positive())
      .default(10),
    role: z.preprocess(firstStringOrUndefined, z.enum(Role).optional()),
    search: z.preprocess(firstStringOrUndefined, z.string().trim().optional()),
    sortBy: z.preprocess(
      firstStringOrUndefined,
      z.enum(['name', 'email', 'role', 'createdAt']).optional()
    ),
    sortOrder: z.preprocess(
      firstStringOrUndefined,
      z.enum(['asc', 'desc']).default('desc')
    ),
  }),
});

registry.register(
  'AdminListUsersQuery',
  userQuerySchema.shape.query.openapi({
    description:
      'Filtering, pagination, and sorting parameters for listing platform users.',
  })
);

export type UserQueryInput = z.infer<typeof userQuerySchema>;

export { userQuerySchema };
