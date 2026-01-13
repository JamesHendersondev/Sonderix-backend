import { Role, UserStatus } from '@prisma/client';
import { z } from 'zod';

import { registry } from '@/lib/openapi-registry';
import { firstOrPrimitive } from '@/shared/utils/dto.util';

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
 *           maximum: 100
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
 *     AdminUpdateUserBody:
 *       type: object
 *       description: Payload for administrative update of a user account.
 *       properties:
 *         name:
 *           type: string
 *           minLength: 2
 *           description: Update display name.
 *         role:
 *           type: string
 *           enum: [ADMIN, MEMBER]
 *           description: Promote or demote the user.
 *         status:
 *           type: string
 *           enum: [ACTIVE, LOCKED, TEMP_LOCKED, DISABLED]
 *           description: Change the account status.
 */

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
        z.coerce
          .number()
          .int()
          .positive()
          .max(100, { message: 'Limit cannot exceed 100 items per page' })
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

const getUserParamsSchema = z.object({
  params: z.object({
    userId: z.string().min(1),
  }),
});

const updateUserSchema = z.object({
  params: z.object({
    userId: z.string().min(1),
  }),
  body: z
    .object({
      name: z.preprocess(
        (v) => firstOrPrimitive(v, 'string'),
        z
          .string()
          .min(2, { message: 'Name must be at least 2 characters' })
          .optional()
      ),
      role: z.preprocess(
        (v) => firstOrPrimitive(v, 'string'),
        z.enum(Role).optional()
      ),
      status: z.preprocess(
        (v) => firstOrPrimitive(v, 'string'),
        z.enum(UserStatus).optional()
      ),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided for update.',
    }),
});

registry.register(
  'AdminUpdateUserBody',
  updateUserSchema.shape.body.openapi({
    description:
      'Fields to update on the user account. At least one field is required.',
  })
);

export type UserQueryInput = z.infer<typeof userQuerySchema>;
export type GetUserParamsInput = z.infer<typeof getUserParamsSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export { getUserParamsSchema, updateUserSchema, userQuerySchema };
