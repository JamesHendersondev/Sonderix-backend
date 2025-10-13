import { registry } from '@/lib/openapi-registry';
import { z } from 'zod';
import { Role } from '@prisma/client';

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
registry.register(
  'AdminListUsersQuery',
  userQuerySchema.shape.query.openapi({
    description:
      'Filtering, pagination, and sorting parameters for listing platform users.',
  })
);

export type UserQueryInput = z.infer<typeof userQuerySchema>;

export { userQuerySchema };
