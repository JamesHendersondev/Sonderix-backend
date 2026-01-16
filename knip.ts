import type { KnipConfig } from 'knip';

const config: KnipConfig = {
  entry: [
    'run-tests.ts',
    'tests/setup.ts',
    'tests/teardown.ts',
    'tests/setup-env.ts',
  ],

  project: ['src/**/*.ts', 'tests/**/*.ts', 'prisma/**/*.ts'],

  ignore: [
    'dist/**',
    'coverage/**',
    'node_modules/**',
    'prisma/migrations/**',
    '**/*.d.ts',
  ],

  ignoreDependencies: ['pino-pretty'],

  ignoreBinaries: ['powershell', 'dotenv'],
};

export default config;
