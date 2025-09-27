import express from 'express';
import authMiddleware from '@/shared/middleware/auth.middleware';
import authorizationMiddleware from '@/shared/middleware/authorize.middleware';

const router = express.Router();

router.get('/users', authMiddleware, authorizationMiddleware(['ADMIN']));
export default router;
