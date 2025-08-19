import validate from '@/shared/middleware/validate.middleware';
import { registerUserSchema } from './auth.dto';
import { register } from './auth.controller';
import express from 'express';

const router = express.Router();

router.post('/register', validate(registerUserSchema), register);

export default router;
