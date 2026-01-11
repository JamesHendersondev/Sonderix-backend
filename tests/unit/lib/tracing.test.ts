/* eslint-disable @typescript-eslint/no-unsafe-assignment */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  startSpy: vi.fn(),
  shutdownSpy: vi.fn(),
  nodeSdkConstructorSpy: vi.fn(),
}));

vi.mock('@opentelemetry/sdk-node', () => {
  return {
    NodeSDK: class MockNodeSDK {
      constructor(options: unknown) {
        mocks.nodeSdkConstructorSpy(options);
      }
      start = mocks.startSpy;
      shutdown = mocks.shutdownSpy;
    },
  };
});

vi.mock('@opentelemetry/auto-instrumentations-node', () => ({
  getNodeAutoInstrumentations: vi
    .fn()
    .mockReturnValue(['mock-instrumentation']),
}));

vi.mock('@opentelemetry/resources', () => ({
  resourceFromAttributes: vi
    .fn()
    .mockReturnValue({ attributes: 'mock-resource' }),
}));

vi.mock('@opentelemetry/sdk-metrics', () => ({
  ConsoleMetricExporter: vi.fn(),
  PeriodicExportingMetricReader: vi.fn(),
}));

vi.mock('@opentelemetry/sdk-trace-node', () => ({
  ConsoleSpanExporter: vi.fn(),
}));

describe('Tracing Initialization', () => {
  let processOnSpy: any;

  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();

    mocks.shutdownSpy.mockResolvedValue(undefined);

    processOnSpy = vi
      .spyOn(process as any, 'on')
      .mockImplementation(() => process);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.exitCode = undefined;
  });

  it('should initialize NodeSDK with correct config and start it immediately', async () => {
    await import('@/lib/tracing');

    expect(mocks.nodeSdkConstructorSpy).toHaveBeenCalledTimes(1);
    expect(mocks.startSpy).toHaveBeenCalledTimes(1);

    const config = mocks.nodeSdkConstructorSpy.mock.calls[0]?.[0];
    const instrumentations = config?.instrumentations;

    expect(config?.resource).toEqual({ attributes: 'mock-resource' });

    expect(instrumentations).toEqual([['mock-instrumentation']]);
  });

  it('should register graceful shutdown handlers for SIGTERM and SIGINT', async () => {
    await import('@/lib/tracing');

    expect(processOnSpy).toHaveBeenCalledWith('SIGTERM', expect.any(Function));
    expect(processOnSpy).toHaveBeenCalledWith('SIGINT', expect.any(Function));
  });

  it('should call shutdown and set exitCode 0 on SIGTERM success', async () => {
    await import('@/lib/tracing');

    const calls = processOnSpy.mock.calls as [string, () => void][];
    const sigtermCall = calls.find((call) => call[0] === 'SIGTERM');

    expect(sigtermCall).toBeDefined();
    if (!sigtermCall) return;

    const handler = sigtermCall[1];

    handler();

    await new Promise((resolve) => setImmediate(resolve));

    expect(mocks.shutdownSpy).toHaveBeenCalledTimes(1);
    expect(process.exitCode).toBe(0);
  });

  it('should call shutdown and set exitCode 0 on SIGINT success', async () => {
    await import('@/lib/tracing');

    const calls = processOnSpy.mock.calls as [string, () => void][];
    const sigintCall = calls.find((call) => call[0] === 'SIGINT');

    expect(sigintCall).toBeDefined();
    if (!sigintCall) return;

    const handler = sigintCall[1];

    handler();
    await new Promise((resolve) => setImmediate(resolve));

    expect(mocks.shutdownSpy).toHaveBeenCalledTimes(1);
    expect(process.exitCode).toBe(0);
  });

  it('should set exitCode 1 if shutdown fails', async () => {
    mocks.shutdownSpy.mockRejectedValueOnce(new Error('Shutdown failed'));
    await import('@/lib/tracing');

    const calls = processOnSpy.mock.calls as [string, () => void][];
    const sigtermCall = calls.find((call) => call[0] === 'SIGTERM');

    expect(sigtermCall).toBeDefined();
    if (!sigtermCall) return;

    const handler = sigtermCall[1];

    handler();
    await new Promise((resolve) => setImmediate(resolve));

    expect(mocks.shutdownSpy).toHaveBeenCalledTimes(1);
    expect(process.exitCode).toBe(1);
  });
});
