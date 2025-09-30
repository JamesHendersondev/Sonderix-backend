import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    threads: false,
    fileParallelism: false,
    maxConcurrency: 1,
    globalSetup: ['./tests/setup.ts'],
    setupFiles: ['./tests/teardown.ts'],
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
  },
  resolve: {
    alias: {
      '@': new URL('./src', import.meta.url).pathname,
    },
  },
});
