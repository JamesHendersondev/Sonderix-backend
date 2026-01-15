import IORedis from 'ioredis';

import { env } from '@/config/env';
import { logger } from '@/lib/logger';

const CHANNEL_NAME = 'system:cache:invalidation';

class RedisSubscriber {
  private client: IORedis;

  constructor() {
    this.client = new IORedis(env.REDIS_URL, {
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
      name: 'sonderix-subscriber',
    });

    this.client.on('error', (err) => {
      logger.error({ err }, 'Redis Subscriber Error');
    });

    this.client.on('connect', () => {
      logger.info('Redis Subscriber connected');
    });
  }

  public async subscribe(): Promise<void> {
    try {
      await this.client.subscribe(CHANNEL_NAME);

      this.client.on('message', (channel, message) => {
        if (channel === CHANNEL_NAME) {
          this.handleInvalidationMessage(message);
        }
      });

      logger.info(`Subscribed to channel: ${CHANNEL_NAME}`);
    } catch (error) {
      logger.error(
        { error },
        'Failed to subscribe to cache invalidation channel'
      );
    }
  }

  private handleInvalidationMessage(message: string): void {
    try {
      const keys = JSON.parse(message) as string[];

      logger.debug({ keys }, 'Received distributed cache invalidation event');
    } catch (error) {
      logger.warn({ error, message }, 'Failed to parse invalidation message');
    }
  }

  public async disconnect(): Promise<void> {
    await this.client.quit();
  }
}

export const redisSubscriber = new RedisSubscriber();
export { RedisSubscriber };
