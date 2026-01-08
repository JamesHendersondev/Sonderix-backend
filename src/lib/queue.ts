import { type ConnectionOptions, Queue } from 'bullmq';

import redis from '@/lib/redis';

const emailQueue = new Queue('emailQueue', {
  connection: redis as unknown as ConnectionOptions,
});

export default emailQueue;
