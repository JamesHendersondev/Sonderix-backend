import { differenceInSeconds } from 'date-fns';

import { logger } from '@/lib/logger';
import prisma from '@/lib/prisma';
import redis from '@/lib/redis';

const BATCH_SIZE = 1000;

const warmSessionCache = async () => {
  logger.info('Starting Async Cache Warming: Sessions...');
  const startTime = Date.now();
  let totalWarmed = 0;
  let cursor: string | undefined;

  try {
    while (true) {
      const sessions = await prisma.session.findMany({
        take: BATCH_SIZE,
        skip: cursor ? 1 : 0,
        cursor: cursor ? { id: cursor } : undefined,
        where: {
          expires: {
            gt: new Date(),
          },
        },
        orderBy: {
          id: 'asc',
        },
        include: {
          user: true,
        },
      });

      if (sessions.length === 0) {
        break;
      }

      const pipeline = redis.pipeline();
      const now = new Date();

      for (const session of sessions) {
        const ttl = differenceInSeconds(session.expires, now);

        if (ttl > 0) {
          const key = `session:${session.tokenHash}`;
          pipeline.setex(key, ttl, JSON.stringify(session));
        }
      }

      await pipeline.exec();

      totalWarmed += sessions.length;
      const last = sessions.at(-1);
      cursor = last?.id;

      await new Promise((resolve) => setImmediate(resolve));
    }

    const duration = Date.now() - startTime;
    logger.info(
      { totalWarmed, duration: `${duration}ms` },
      'Cache Warming Completed: Sessions'
    );
  } catch (error) {
    logger.error({ error }, 'Cache Warming Failed');
  }
};

export { warmSessionCache };
