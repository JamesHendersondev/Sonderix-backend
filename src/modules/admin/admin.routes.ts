import express from 'express';
import authMiddleware from '@/shared/middleware/auth.middleware';
import authorizationMiddleware from '@/shared/middleware/authorize.middleware';
import validate from '@/shared/middleware/validate.middleware';
import { userQuerySchema } from './admin.dto';
import * as adminController from './admin.controller';

const router = express.Router();

router.get(
  '/users',
  authMiddleware,
  authorizationMiddleware(['ADMIN']),
  validate(userQuerySchema),
  adminController.listUsers
);

export default router;
