import type { KnipConfig } from 'knip';

const config: KnipConfig = {
  entry: [
    'src/index.ts',
    'src/worker.ts',

    'prisma/seed.ts',
    'prisma/devSeed.ts',

    'tests/setup.ts',
    'tests/setup-env.ts',
    'tests/teardown.ts',
    'run-tests.ts',

    'eslint.config.ts',
    'vitest.config.ts',
    'commitlint.config.ts',
    'prisma.config.ts',
  ],

  project: ['src/**/*.ts', 'tests/**/*.ts', 'prisma/**/*.ts'],

  ignore: [
    'dist/**',
    'coverage/**',
    'node_modules/**',
    'prisma/migrations/**',
    '**/*.d.ts',
  ],

  ignoreDependencies: [
    'husky',
    'lint-staged',
    'markdownlint-cli2',
    'pino-pretty',
    'cross-env',
    'rimraf',
    'npm-run-all',
    'tsc-alias',
    'tsconfig-paths',
    'tsx',
  ],
};

export default config;
