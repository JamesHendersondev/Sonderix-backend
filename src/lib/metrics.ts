import type { PrismaClient } from '@prisma/client';
import type { Queue } from 'bullmq';
import type { NextFunction, Request, Response } from 'express';
import {
  collectDefaultMetrics,
  Counter,
  Gauge,
  Histogram,
  Registry,
} from 'prom-client';

type MetricsBundle = {
  registry: Registry;
  httpRequestsTotal: Counter<'method' | 'route' | 'status_code'>;
  httpRequestDurationSeconds: Histogram<'method' | 'route'>;
  httpRequestsInFlight: Gauge<'method' | 'route'>;
  dbPoolConnectionsActive: Gauge;
  dbPoolConnectionsIdle: Gauge;
  bullmqQueueWaiting: Gauge<'queue'>;
  bullmqQueueActive: Gauge<'queue'>;
  bullmqQueueFailed: Gauge<'queue'>;
};

declare global {
  var __sonderixMetrics: MetricsBundle | undefined;
}

const ensureMetrics = (): MetricsBundle => {
  if (globalThis.__sonderixMetrics) {
    return globalThis.__sonderixMetrics;
  }

  const registry = new Registry();
  collectDefaultMetrics({ register: registry });

  const httpRequestsTotal = new Counter({
    name: 'http_requests_total',
    help: 'Total count of HTTP requests received',
    labelNames: ['method', 'route', 'status_code'],
    registers: [registry],
  });

  const httpRequestDurationSeconds = new Histogram({
    name: 'http_request_duration_seconds',
    help: 'HTTP request duration in seconds',
    labelNames: ['method', 'route'],
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
    registers: [registry],
  });

  const httpRequestsInFlight = new Gauge({
    name: 'http_requests_in_flight',
    help: 'Number of HTTP requests currently being processed',
    labelNames: ['method', 'route'],
    registers: [registry],
  });

  const dbPoolConnectionsActive = new Gauge({
    name: 'db_pool_connections_active',
    help: 'Number of active database connections',
    registers: [registry],
  });

  const dbPoolConnectionsIdle = new Gauge({
    name: 'db_pool_connections_idle',
    help: 'Number of idle database connections',
    registers: [registry],
  });

  const bullmqQueueWaiting = new Gauge({
    name: 'bullmq_queue_waiting',
    help: 'Number of jobs waiting in the queue',
    labelNames: ['queue'],
    registers: [registry],
  });

  const bullmqQueueActive = new Gauge({
    name: 'bullmq_queue_active',
    help: 'Number of jobs currently being processed',
    labelNames: ['queue'],
    registers: [registry],
  });

  const bullmqQueueFailed = new Gauge({
    name: 'bullmq_queue_failed',
    help: 'Number of jobs in the failed state',
    labelNames: ['queue'],
    registers: [registry],
  });

  globalThis.__sonderixMetrics = {
    registry,
    httpRequestsTotal,
    httpRequestDurationSeconds,
    httpRequestsInFlight,
    dbPoolConnectionsActive,
    dbPoolConnectionsIdle,
    bullmqQueueWaiting,
    bullmqQueueActive,
    bullmqQueueFailed,
  };

  return globalThis.__sonderixMetrics;
};

const {
  registry,
  httpRequestsTotal,
  httpRequestDurationSeconds,
  httpRequestsInFlight,
  dbPoolConnectionsActive,
  dbPoolConnectionsIdle,
  bullmqQueueWaiting,
  bullmqQueueActive,
  bullmqQueueFailed,
} = ensureMetrics();

const sanitizeRoute = (value?: string): string => {
  if (!value) {
    return 'unknown_route';
  }

  const withoutQuery = value.split('?')[0];
  const collapsedSlashes = withoutQuery.replaceAll(/\/+/g, '/');
  const normalized =
    collapsedSlashes.endsWith('/') && collapsedSlashes !== '/'
      ? collapsedSlashes.slice(0, -1)
      : collapsedSlashes;

  return normalized || '/';
};

const resolveRouteLabel = (req: Request): string => {
  const route = req.route as { path?: string };

  if (route?.path) {
    const base = req.baseUrl ?? '';

    return sanitizeRoute(base + route.path);
  }
  if (req.baseUrl) {
    return sanitizeRoute(req.baseUrl);
  }
  if (req.path) {
    return sanitizeRoute(req.path);
  }
  if (req.originalUrl) {
    return sanitizeRoute(req.originalUrl);
  }
  return 'unknown_route';
};

export const metricsMiddleware = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const startTime = process.hrtime.bigint();
  const inFlightLabels = {
    method: req.method,
    route: resolveRouteLabel(req),
  } as const;

  let completed = false;

  httpRequestsInFlight.inc(inFlightLabels);

  res.once('finish', () => {
    completed = true;
    const route = resolveRouteLabel(req);
    const durationNanoseconds = process.hrtime.bigint() - startTime;
    const durationSeconds = Number(durationNanoseconds) / 1_000_000_000;
    const baseLabels = { method: req.method, route } as const;

    httpRequestsTotal.inc({
      ...baseLabels,
      status_code: res.statusCode.toString(),
    });
    httpRequestDurationSeconds.observe(baseLabels, durationSeconds);
    httpRequestsInFlight.dec(inFlightLabels);
  });

  res.once('close', () => {
    if (!completed) {
      httpRequestsInFlight.dec(inFlightLabels);
    }
  });

  next();
};

let metricsCollectionInterval: NodeJS.Timeout | null = null;

export const startMetricsCollection = (
  prisma: PrismaClient,
  queues: Queue | Queue[]
): void => {
  if (metricsCollectionInterval) {
    return;
  }

  const queueArray = Array.isArray(queues) ? queues : [queues];

  metricsCollectionInterval = setInterval(async () => {
    try {
      const connectionStats = await prisma.$queryRaw<
        Array<{ state: string; count: bigint }>
      >`
        SELECT
          state,
          COUNT(*) as count
        FROM pg_stat_activity
        WHERE datname = current_database()
        GROUP BY state
      `;

      let active = 0;
      let idle = 0;

      for (const stat of connectionStats) {
        const count = Number(stat.count);
        if (stat.state === 'active') {
          active += count;
        } else if (stat.state === 'idle') {
          idle += count;
        }
      }

      dbPoolConnectionsActive.set(active);
      dbPoolConnectionsIdle.set(idle);

      for (const queue of queueArray) {
        const queueName = queue.name;
        const counts = await queue.getJobCounts('waiting', 'active', 'failed');

        bullmqQueueWaiting.set({ queue: queueName }, counts.waiting || 0);
        bullmqQueueActive.set({ queue: queueName }, counts.active || 0);
        bullmqQueueFailed.set({ queue: queueName }, counts.failed || 0);
      }
    } catch (error) {
      console.error('Error collecting infrastructure metrics:', error);
    }
  }, 5000);
};

export const stopMetricsCollection = (): void => {
  if (metricsCollectionInterval) {
    clearInterval(metricsCollectionInterval);
    metricsCollectionInterval = null;
  }
};

export { registry };
