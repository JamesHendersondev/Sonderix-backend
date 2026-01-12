/* eslint-disable @typescript-eslint/no-unsafe-return */
/* eslint-disable @typescript-eslint/consistent-type-imports */
import type { LoggerOptions } from 'pino';
import pino from 'pino';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const pinoInitSpy = vi.fn();

vi.mock('pino', async (importOriginal) => {
  const actual = await importOriginal<typeof import('pino')>();
  return {
    ...actual,
    default: (...args: any[]) => {
      pinoInitSpy(args[0]);
      return (actual as any).default(...args);
    },
  };
});

describe('Logger Configuration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
  });

  it('should configure redaction for sensitive fields', async () => {
    await import('@/lib/logger');

    expect(pinoInitSpy).toHaveBeenCalled();
    const options = pinoInitSpy.mock.calls[0]?.[0] as LoggerOptions;

    expect(options.redact).toBeDefined();
    if (typeof options.redact === 'object' && !Array.isArray(options.redact)) {
      expect(options.redact.censor).toBe('[REDACTED]');
      expect(options.redact.paths).toEqual(
        expect.arrayContaining([
          'req.headers.authorization',
          'req.body.password',
          'req.body.token',
          'req.body.accessToken',
          'req.body.refreshToken',
        ])
      );
    }

    const testOptions = { ...options };
    delete testOptions.transport;
    testOptions.level = 'info';

    const stream = {
      write: vi.fn(),
    };

    const testLogger = pino(testOptions, stream);

    const sensitiveData = {
      req: {
        headers: {
          authorization: 'Bearer secret-token',
          cookie: 'session=secret',
        },
        body: {
          password: 'super-secret-password',
          name: 'John Doe',
        },
      },
    };

    testLogger.info(sensitiveData, 'Sensitive Request');

    expect(stream.write).toHaveBeenCalled();
    const logOutput = JSON.parse(stream.write.mock.calls[0]?.[0] as string) as {
      req: {
        headers: { authorization: string; cookie: string };
        body: { password: string; name: string };
      };
    };

    expect(logOutput.req.headers.authorization).toBe('[REDACTED]');
    expect(logOutput.req.headers.cookie).toBe('[REDACTED]');
    expect(logOutput.req.body.password).toBe('[REDACTED]');
    expect(logOutput.req.body.name).toBe('John Doe');
  });
});
