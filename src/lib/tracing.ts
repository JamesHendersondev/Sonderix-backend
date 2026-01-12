import { loadEnvFile } from '@/config/envLoader';

loadEnvFile();

import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { resourceFromAttributes } from '@opentelemetry/resources';
import {
  ConsoleMetricExporter,
  PeriodicExportingMetricReader,
} from '@opentelemetry/sdk-metrics';
import { NodeSDK } from '@opentelemetry/sdk-node';
import { ConsoleSpanExporter } from '@opentelemetry/sdk-trace-node';
import {
  ATTR_SERVICE_NAME,
  ATTR_SERVICE_VERSION,
} from '@opentelemetry/semantic-conventions';

const otlpEndpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT;
const otlpHeaders = process.env.OTEL_EXPORTER_OTLP_HEADERS;

const parseHeaders = (headerStr: string): Record<string, string> => {
  const headers: Record<string, string> = {};
  headerStr.split(',').forEach((pair) => {
    const [key, value] = pair.split('=');
    if (key && value) headers[key.trim()] = value.trim();
  });
  return headers;
};

const traceExporter = otlpEndpoint
  ? new (OTLPTraceExporter as unknown as new (options: unknown) => never)({
      url: otlpEndpoint,
      headers: otlpHeaders ? parseHeaders(otlpHeaders) : undefined,
    })
  : new (ConsoleSpanExporter as unknown as new () => never)();

const sdk = new (NodeSDK as unknown as new (options: unknown) => {
  start: () => void;
  shutdown: () => Promise<void>;
})({
  resource: (
    resourceFromAttributes as unknown as (
      attributes: Record<string, unknown>
    ) => never
  )({
    [ATTR_SERVICE_NAME]: 'Sonderix',
    [ATTR_SERVICE_VERSION]: '1.0.0',
  }),
  traceExporter: traceExporter,
  metricReader: new (PeriodicExportingMetricReader as unknown as new (
    options: unknown
  ) => never)({
    exporter: new (ConsoleMetricExporter as unknown as new () => never)(),
  }),
  instrumentations: [
    getNodeAutoInstrumentations({
      '@opentelemetry/instrumentation-fs': { enabled: false },
    }),
  ],
});

sdk.start();

process.on('SIGTERM', () => {
  sdk
    .shutdown()
    .then(() => {
      process.exitCode = 0;
    })
    .catch(() => {
      process.exitCode = 1;
    });
});

process.on('SIGINT', () => {
  sdk
    .shutdown()
    .then(() => {
      process.exitCode = 0;
    })
    .catch(() => {
      process.exitCode = 1;
    });
});
