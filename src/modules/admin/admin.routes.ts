import express from 'express';
import { container } from 'tsyringe';

import { AdminController } from '@/modules/admin/admin.controller';
import { userQuerySchema } from '@/modules/admin/admin.dto';
import authMiddleware from '@/shared/middleware/auth.middleware';
import authorizationMiddleware from '@/shared/middleware/authorize.middleware';
import rateLimiterMiddleware from '@/shared/middleware/rate-limit.middleware';
import validate from '@/shared/middleware/validate.middleware';

const router = express.Router();
const adminController = container.resolve(AdminController);

/**
 * @openapi
 * /admin/users:
 *   get:
 *     tags:
 *       - Admin
 *     summary: List users with pagination and filtering
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *         description: Page number to retrieve (default 1).
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *         description: Maximum results per page (default 10).
 *       - in: query
 *         name: role
 *         schema:
 *           type: string
 *           enum: [ADMIN, MEMBER]
 *         description: Filter results by user role.
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Case-insensitive search on name and email.
 *       - in: query
 *         name: sortBy
 *         schema:
 *           type: string
 *           enum: [name, email, role, createdAt]
 *         description: Field to sort by (default createdAt).
 *       - in: query
 *         name: sortOrder
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *         description: Sort direction (default desc).
 *     responses:
 *       '200':
 *         description: Paged user list returned successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - data
 *                 - pagination
 *               properties:
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       id:
 *                         type: string
 *                       name:
 *                         type: string
 *                         nullable: true
 *                       email:
 *                         type: string
 *                         format: email
 *                       role:
 *                         type: string
 *                       emailVerified:
 *                         type: string
 *                         format: date-time
 *                         nullable: true
 *                       avatarUrl:
 *                         type: string
 *                         format: uri
 *                         nullable: true
 *                       stripeCustomerId:
 *                         type: string
 *                         nullable: true
 *                       createdAt:
 *                         type: string
 *                         format: date-time
 *                       updatedAt:
 *                         type: string
 *                         format: date-time
 *                 pagination:
 *                   type: object
 *                   required:
 *                     - totalUsers
 *                     - totalPages
 *                     - currentPage
 *                     - limit
 *                   properties:
 *                     totalUsers:
 *                       type: integer
 *                     totalPages:
 *                       type: integer
 *                     currentPage:
 *                       type: integer
 *                     limit:
 *                       type: integer
 *       '401':
 *         description: Access token missing or invalid.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '403':
 *         description: Current user lacks admin permissions.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get(
  '/users',
  authMiddleware,
  rateLimiterMiddleware('identity'),
  authorizationMiddleware(['ADMIN']),
  validate(userQuerySchema),
  adminController.listUsers.bind(adminController)
);

export default router;
