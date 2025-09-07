import express from 'express';
import authMiddleware from '@/shared/middleware/auth.middleware';
import { getMe } from '@/modules/users/users.controller';

const router = express.Router();

router.get('/me', authMiddleware, getMe);

export default router;
