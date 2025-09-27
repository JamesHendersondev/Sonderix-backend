import express from 'express';
import authMiddleware from '@/shared/middleware/auth.middleware';
import authorizationMiddleware from '@/shared/middleware/authorize.middleware';
import * as adminController from './admin.controller';

const router = express.Router();

router.get(
  '/users',
  authMiddleware,
  authorizationMiddleware(['ADMIN']),
  adminController.listUsers
);

export default router;
