import express from 'express';

import { checkHealth } from '@/modules/health/health.controller';

const router = express.Router();

router.get('/health', checkHealth);

export default router;
