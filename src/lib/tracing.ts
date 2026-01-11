import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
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
  traceExporter: new (ConsoleSpanExporter as unknown as new () => never)(),
  metricReader: new (PeriodicExportingMetricReader as unknown as new (
    options: unknown
  ) => never)({
    exporter: new (ConsoleMetricExporter as unknown as new () => never)(),
  }),
  instrumentations: [getNodeAutoInstrumentations()],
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
