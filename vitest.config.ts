import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    testTimeout: 20000,
    globals: true,
    environment: 'node',
    pool: 'threads',
    poolOptions: {
      threads: {
        singleThread: true,
      },
    },
    include: ['tests/**/*.test.ts'],
    // We are currently experiencing issues with the testing and authentication system updates.
    // Once both branches (testing and authentication) are merged, we will fix these.
    // Temporarily excluding the following test:
    exclude: ['tests/e2e/users.flow.test.ts'],
    // include: ['tests/e2e/account.flow.test.ts'],
    globalSetup: ['./tests/setup.ts'],
    setupFiles: ['./tests/load-env.ts', './tests/teardown.ts'],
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
