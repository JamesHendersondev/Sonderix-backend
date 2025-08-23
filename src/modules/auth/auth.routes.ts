import validate from '@/shared/middleware/validate.middleware';
import { loginSchema, registerUserSchema, verifyEmailSchema } from './auth.dto';
import { login, register, verifyEmail } from './auth.controller';
import express from 'express';

const router = express.Router();

router.post('/register', validate(registerUserSchema), register);
router.get('/verify-email', validate(verifyEmailSchema), verifyEmail);
router.post('/login', validate(loginSchema), login);

export default router;
