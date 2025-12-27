import { Queue } from 'bullmq';

import redis from '@/lib/redis';

const emailQueue = new Queue('emailQueue', { connection: redis });

export default emailQueue;
