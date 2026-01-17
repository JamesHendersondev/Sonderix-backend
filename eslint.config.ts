/**
 * Production ESLint v9 Configuration for Sonderix Backend
 * 2026-Ready: Node.js 20+ | TypeScript 5.9+ | Express | Prisma
 *
 * Philosophy: Catch real bugs, not style preferences.
 * Optimized for modern, concise TypeScript patterns.
 */

import js from '@eslint/js';
import vitestPlugin from '@vitest/eslint-plugin';
import { defineConfig } from 'eslint/config';
import importPlugin from 'eslint-plugin-import';
import nodePlugin from 'eslint-plugin-n';
import prettierRecommended from 'eslint-plugin-prettier/recommended';
import securityPlugin from 'eslint-plugin-security';
import simpleImportSort from 'eslint-plugin-simple-import-sort';
import unicornPlugin from 'eslint-plugin-unicorn';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig(
  // ==================== GLOBAL IGNORES ====================
  {
    name: 'sonderix/ignores',
    ignores: [
      'node_modules',
      'dist',
      'build',
      'coverage',
      '**/*.generated.ts',
      '.husky',
    ],
  },

  // ==================== BASE JS ====================
  {
    name: 'sonderix/js-base',
    files: ['**/*.js', '**/*.mjs', '**/*.cjs'],
    ...js.configs.recommended,
    languageOptions: {
      globals: globals.node,
    },
  },

  // ==================== TYPESCRIPT BASE ====================
  {
    name: 'sonderix/typescript-base',
    files: ['**/*.ts'],
    languageOptions: {
      globals: globals.node,
      parser: tseslint.parser,
      parserOptions: {
        project: './tsconfig.eslint.json',
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },

  // ==================== TYPESCRIPT STRICT (TYPE-CHECKED) ====================
  ...tseslint.configs.strictTypeChecked.map((config) => ({
    ...config,
    files: ['**/*.ts'],
  })),
  {
    name: 'sonderix/typescript-rules',
    files: ['**/*.ts'],
    rules: {
      // ===== ASYNC/PROMISE SAFETY =====
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': [
        'error',
        {
          checksVoidReturn: {
            arguments: false,
            attributes: false,
            inheritedMethods: true,
          },
        },
      ],
      '@typescript-eslint/await-thenable': 'error',
      '@typescript-eslint/require-await': 'error',
      '@typescript-eslint/promise-function-async': 'error',

      // ===== TYPE SAFETY =====
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unsafe-argument': 'error',
      '@typescript-eslint/no-unsafe-assignment': 'error',
      '@typescript-eslint/no-unsafe-call': 'error',
      '@typescript-eslint/no-unsafe-member-access': 'error',
      '@typescript-eslint/no-unsafe-return': 'error',
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'separate-type-imports' },
      ],
      '@typescript-eslint/consistent-type-exports': 'error',
      '@typescript-eslint/restrict-template-expressions': [
        'error',
        { allowNumber: true },
      ],

      // ===== MODERNIZATION RULES =====
      '@typescript-eslint/no-extraneous-class': 'error',
      '@typescript-eslint/consistent-indexed-object-style': ['error', 'record'],
      '@typescript-eslint/no-require-imports': 'error',
      '@typescript-eslint/unbound-method': 'error',
      '@typescript-eslint/no-dynamic-delete': 'error',
      '@typescript-eslint/prefer-namespace-keyword': 'error',

      // ===== TURN OFF STYLE ENFORCEMENT =====
      '@typescript-eslint/consistent-type-definitions': 'off',
      '@typescript-eslint/array-type': 'off',
      '@typescript-eslint/prefer-nullish-coalescing': 'off',
      '@typescript-eslint/prefer-optional-chain': 'off',

      // ===== RELAX OVERLY STRICT RULES =====
      '@typescript-eslint/strict-boolean-expressions': 'off',
      '@typescript-eslint/no-confusing-void-expression': 'off',
      '@typescript-eslint/no-unnecessary-condition': 'off',
      '@typescript-eslint/prefer-string-starts-ends-with': 'off',
      '@typescript-eslint/prefer-includes': 'off',
      '@typescript-eslint/non-nullable-type-assertion-style': 'off',
    },
  },

  // ==================== SECURITY ====================
  {
    name: 'sonderix/security',
    files: ['**/*.ts', '**/*.js', '**/*.mjs'],
    plugins: {
      // @ts-expect-error - Type incompatibility with flat config, but works at runtime
      security: securityPlugin,
      n: nodePlugin,
    },
    // Only use rules directly:
    rules: {
      'security/detect-bidi-characters': 'error',
      'security/detect-eval-with-expression': 'error',
      'security/detect-child-process': 'error',
      'security/detect-non-literal-regexp': 'warn',
      'security/detect-object-injection': 'warn',
      'security/detect-new-buffer': 'off',
      'n/no-deprecated-api': 'error',
      'n/process-exit-as-throw': 'error',
      'n/prefer-node-protocol': 'off',
      'n/no-process-exit': 'error',
    },
  },

  // ==================== IMPORTS ====================
  {
    name: 'sonderix/imports',
    files: ['**/*.ts', '**/*.js', '**/*.mjs'],
    plugins: {
      import: importPlugin,
      'simple-import-sort': simpleImportSort,
    },
    settings: {
      'import/resolver': {
        typescript: {
          alwaysTryTypes: true,
          project: './tsconfig.json',
        },
        node: true,
      },
      'import/extensions': ['.ts', '.js', '.mjs'],
    },
    rules: {
      'import/no-unresolved': 'error',
      'import/no-cycle': 'error',
      'import/newline-after-import': 'error',
      'import/no-duplicates': 'error',
      'simple-import-sort/imports': [
        'error',
        {
          groups: [['^\\u0000'], ['^node:'], ['^@?\\w'], ['^@/'], ['^\\.']],
        },
      ],
      'simple-import-sort/exports': 'error',
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['../*'],
              message:
                'Usage of relative parent imports is forbidden. Please use "@/..." alias.',
            },
          ],
        },
      ],
    },
  },

  // ==================== CODE QUALITY ====================
  {
    name: 'sonderix/quality',
    files: ['**/*.ts', '**/*.js', '**/*.mjs'],
    plugins: { unicorn: unicornPlugin },
    rules: {
      'unicorn/prefer-structured-clone': 'error',
      'unicorn/prefer-array-flat-map': 'error',
      'unicorn/prefer-string-replace-all': 'error',
      'unicorn/prefer-module': 'error',
      'unicorn/prefer-at': 'error',
      'unicorn/prefer-top-level-await': 'error',
      'unicorn/better-regex': 'warn',
      'unicorn/empty-brace-spaces': 'error',
    },
  },

  // ==================== CONSOLE POLICY (MAIN APP) ====================
  {
    name: 'sonderix/console-policy',
    files: ['src/**/*.ts'],
    ignores: ['src/index.ts', 'src/worker.ts'],
    rules: {
      'no-console': ['error', { allow: ['warn', 'error'] }],
    },
  },

  // ==================== TEST FILES ====================
  {
    name: 'sonderix/vitest',
    files: ['**/*.test.ts', '**/*.spec.ts', 'tests/**/*.ts'],
    plugins: { vitest: vitestPlugin },
    languageOptions: {
      globals: vitestPlugin.environments.env.globals,
    },
    rules: {
      'vitest/max-nested-describe': ['error', { max: 3 }],
      'vitest/no-disabled-tests': 'warn',
      'vitest/require-top-level-describe': 'off',
      'vitest/expect-expect': 'off',
      '@typescript-eslint/no-unused-expressions': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/unbound-method': 'off',
      'no-console': 'off',
    },
  },

  // ==================== PRISMA SEEDS ====================
  {
    name: 'sonderix/prisma',
    files: ['prisma/**/*.ts'],
    rules: {
      'n/no-process-exit': 'off',
      'no-console': 'off',
      '@typescript-eslint/no-floating-promises': 'off',
      '@typescript-eslint/require-await': 'off',
    },
  },

  // ==================== WORKER FILES ====================
  {
    name: 'sonderix/worker',
    files: ['src/worker.ts', 'src/workers/**/*.ts'],
    rules: {
      'no-console': 'off',
    },
  },

  // ==================== CONFIG FILES ====================
  {
    name: 'sonderix/config',
    files: [
      '*.config.ts',
      '*.config.mjs',
      '*.config.js',
      'vitest.config.ts',
      'commitlint.config.ts',
    ],
    rules: {
      'import/no-default-export': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
    },
  },

  // ==================== DTOs & TYPES ====================
  {
    name: 'sonderix/types',
    files: [
      '**/*.dto.ts',
      '**/*.types.ts',
      '**/*.interface.ts',
      '**/types/**/*.ts',
    ],
    rules: {
      'import/no-unused-modules': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
    },
  },

  // ==================== PRETTIER (MUST BE LAST!) ====================
  {
    name: 'sonderix/prettier',
    ...prettierRecommended,
    rules: {
      ...prettierRecommended.rules,
      'prettier/prettier': [
        'error',
        {
          endOfLine: 'auto',
        },
      ],
    },
  }
);
