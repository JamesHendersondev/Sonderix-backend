import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    testTimeout: 30000,
    globals: true,
    environment: 'node',

    pool: 'forks',
    isolate: false,
    maxWorkers: 1,
    fileParallelism: false,

    sequence: {
      concurrent: false,
      shuffle: false,
      hooks: 'stack',
    },

    include: ['tests/e2e/auth.security.test.ts'],
    exclude: ['**/node_modules/**', '**/dist/**', '**/coverage/**'],
    globalSetup: ['./tests/setup.ts'],
    setupFiles: ['./tests/setup-env.ts', './tests/teardown.ts'],
    reporters: ['default'],
    outputFile: {
      json: './test-results.json',
    },
    retry: 0,
    bail: process.env.CI ? 1 : 0,
    coverage: {
      provider: 'v8',
      enabled: false,
      reporter: ['text'],
      reportsDirectory: './coverage',
      include: ['src/**/*.ts'],
      exclude: [
        'src/index.ts',
        'src/app.ts',
        'src/config/**',
        'src/lib/**',
        'src/@types/**',
        '**/*.dto.ts',
        '**/*.types.ts',
        '**/*.interface.ts',
        '**/types/**',
      ],
    },
    ui: false,
    watch: false,
    passWithNoTests: false,
    snapshotFormat: {
      printBasicPrototype: false,
    },
  },
  resolve: {
    alias: {
      '@': new URL('./src', import.meta.url).pathname,
      tests: new URL('./tests', import.meta.url).pathname,
    },
  },
  build: {
    sourcemap: false,
  },
});
