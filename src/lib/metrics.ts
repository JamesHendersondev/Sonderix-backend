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

  globalThis.__sonderixMetrics = {
    registry,
    httpRequestsTotal,
    httpRequestDurationSeconds,
    httpRequestsInFlight,
  };

  return globalThis.__sonderixMetrics;
};

const {
  registry,
  httpRequestsTotal,
  httpRequestDurationSeconds,
  httpRequestsInFlight,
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

export {
  httpRequestDurationSeconds,
  httpRequestsInFlight,
  httpRequestsTotal,
  registry,
};
