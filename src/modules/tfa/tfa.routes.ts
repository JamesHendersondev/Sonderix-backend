import express from 'express';
import * as tfaController from './tfa.controller';
import validate from '@/shared/middleware/validate.middleware';
import authMiddleware from '@/shared/middleware/auth.middleware';
import { enableTfaSchema } from './tfa.dto';

const router = express.Router();

router.post('/register', authMiddleware, tfaController.initiateTfaSetup);

router.post(
  '/enable',
  authMiddleware,
  validate(enableTfaSchema),
  tfaController.enableTfa
);

export default router;
