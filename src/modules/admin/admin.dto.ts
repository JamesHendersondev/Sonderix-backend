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

const firstOrPrimitive = (
  val: unknown,
  type: 'string' | 'number' = 'string'
): unknown => {
  if (Array.isArray(val)) val = val[0];

  if (val == null || (type === 'string' && val === '')) return undefined;

  if (type === 'string') {
    if (
      typeof val === 'string' ||
      typeof val === 'number' ||
      typeof val === 'boolean' ||
      typeof val === 'bigint' ||
      typeof val === 'symbol'
    ) {
      return String(val);
    }
    return undefined;
  }

  return val;
};

const userQuerySchema = z.object({
  query: z.object({
    page: z
      .preprocess(
        (v) => firstOrPrimitive(v, 'number'),
        z.coerce.number().int().positive()
      )
      .default(1),
    limit: z
      .preprocess(
        (v) => firstOrPrimitive(v, 'number'),
        z.coerce.number().int().positive()
      )
      .default(10),
    role: z.preprocess(
      (v) => firstOrPrimitive(v, 'string'),
      z.enum(Role).optional()
    ),
    search: z.preprocess(
      (v) => firstOrPrimitive(v, 'string'),
      z.string().trim().optional()
    ),
    sortBy: z.preprocess(
      (v) => firstOrPrimitive(v, 'string'),
      z.enum(['name', 'email', 'role', 'createdAt']).optional()
    ),
    sortOrder: z.preprocess(
      (v) => firstOrPrimitive(v, 'string'),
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
