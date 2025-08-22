import validate from '@/shared/middleware/validate.middleware';
import { registerUserSchema, verifyEmailSchema } from './auth.dto';
import { register, verifyEmail } from './auth.controller';
import express from 'express';

const router = express.Router();

router.post('/register', validate(registerUserSchema), register);
router.get('/verify-email', validate(verifyEmailSchema), verifyEmail);

export default router;
