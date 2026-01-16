import type { KnipConfig } from 'knip';

const config: KnipConfig = {
  entry: ['run-tests.ts'],

  project: ['src/**/*.ts', 'tests/**/*.ts', 'prisma/**/*.ts'],

  ignore: [
    'dist/**',
    'coverage/**',
    'node_modules/**',
    'prisma/migrations/**',
    '**/*.d.ts',
  ],

  ignoreDependencies: ['pino-pretty', 'markdownlint-cli2'],

  ignoreBinaries: ['dotenv'],
};

export default config;
