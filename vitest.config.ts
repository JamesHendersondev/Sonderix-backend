import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    testTimeout: 30000,
    globals: true,
    environment: 'node',
    pool: 'threads',
    poolOptions: {
      threads: {
        singleThread: true,
      },
    },
    include: ['tests/e2e/billing.flow.test.ts'],
    exclude: [
      'tests/integration/rate-limit-loop.test.ts',
      'tests/unit/middleware/rateLimit.middleware.test.ts',
    ],
    globalSetup: ['./tests/setup.ts'],
    setupFiles: ['./tests/setup-env.ts', './tests/teardown.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      include: ['src/**/*.ts'],
      exclude: [
        'src/index.ts',
        'src/app.ts',
        'src/config/**',
        'src/lib/**',
        'src/@types/**',
        '**/*.dto.ts',
        '**/*.types.ts',
      ],
      all: true,
    },

    ui: true,
    api: {
      port: 3110,
      host: 'localhost',
      strictPort: true,
    },
    open: false,
  },
  resolve: {
    alias: {
      '@': new URL('./src', import.meta.url).pathname,
      '@test': new URL('./src', import.meta.url).pathname,
    },
  },
});
