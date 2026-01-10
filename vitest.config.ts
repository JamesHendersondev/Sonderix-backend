import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    testTimeout: 30000,
    globals: true,
    environment: 'node',

    pool: 'threads',
    fileParallelism: false,
    maxWorkers: 1,
    isolate: true,

    sequence: {
      concurrent: false,
      shuffle: false,
      seed: Date.now(),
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
      reporter: ['text', 'json', 'html', 'lcov'],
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
      clean: true,
      cleanOnRerun: true,
      thresholds: {
        lines: 80,
        functions: 80,
        branches: 80,
        statements: 80,
      },
    },
    snapshotFormat: {
      escapeString: true,
      printBasicPrototype: true,
    },
    ui: false,
    api: {
      port: 3110,
      host: 'localhost',
      strictPort: true,
    },
    watch: true,
    passWithNoTests: false,
  },
  resolve: {
    alias: {
      '@': new URL('./src', import.meta.url).pathname,
      tests: new URL('./tests', import.meta.url).pathname,
    },
  },
  build: {
    sourcemap: false,
    rollupOptions: {
      onwarn(warning, warn) {
        // Suppress sourcemap warnings
        if (warning.code === 'SOURCEMAP_ERROR') return;
        if (warning.message?.includes('Sourcemap')) return;
        warn(warning);
      },
    },
  },
  server: {
    sourcemapIgnoreList(sourcePath) {
      return sourcePath.includes('node_modules');
    },
  },
});
