import { container } from 'tsyringe';

import { logger } from '@/lib/logger';
import redis from '@/lib/redis';
import { CacheInvalidationRepository } from '@/modules/cache/cache-invalidation.repository';
import { CacheService } from '@/shared/services/cache.service';

const BATCH_SIZE = 50;
const POLLING_INTERVAL_MS = 2000;
const CHANNEL_NAME = 'system:cache:invalidation';

let isRunning = false;
let timeoutId: NodeJS.Timeout | null = null;

const processInvalidationEvents = async () => {
  if (isRunning) return;
  isRunning = true;

  const repository = container.resolve(CacheInvalidationRepository);
  const cacheService = container.resolve(CacheService);

  try {
    const events = await repository.findPendingEvents(BATCH_SIZE);

    if (events.length === 0) {
      isRunning = false;
      return;
    }

    const allKeys: string[] = [];
    const eventIds: string[] = [];

    for (const event of events) {
      allKeys.push(...event.keys);
      eventIds.push(event.id);
    }

    const uniqueKeys = [...new Set(allKeys)];

    if (uniqueKeys.length > 0) {
      await Promise.all(
        uniqueKeys.map(async (key) => cacheService.delete(key))
      );
      await redis.publish(CHANNEL_NAME, JSON.stringify(uniqueKeys));
    }

    await repository.markProcessed(eventIds);

    logger.info(
      { count: events.length, keys: uniqueKeys.length },
      'Processed cache invalidation events'
    );
  } catch (error) {
    logger.error({ error }, 'Error processing cache invalidation events');
  } finally {
    isRunning = false;
  }
};

const startCacheWorker = () => {
  logger.info('Starting Cache Invalidation Worker...');

  void processInvalidationEvents();

  timeoutId = setInterval(() => {
    void processInvalidationEvents();
  }, POLLING_INTERVAL_MS);
};

const stopCacheWorker = () => {
  if (timeoutId) {
    clearInterval(timeoutId);
    timeoutId = null;
    logger.info('Cache Invalidation Worker stopped.');
  }
};

export { processInvalidationEvents, startCacheWorker, stopCacheWorker };
