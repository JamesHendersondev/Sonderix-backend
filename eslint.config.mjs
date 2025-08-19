import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-plugin-prettier/recommended';

export default tseslint.config(
  {
    ignores: ['node_modules/', 'dist/', 'build/', 'coverage/'],
  },

  js.configs.recommended,
  ...tseslint.configs.recommended,
  prettier,

  {
    files: ['**/*.ts', '**/*.js'],
    languageOptions: {
      globals: {},
    },
    rules: {
      '@typescript-eslint/no-unused-vars': 'off',
      'prettier/prettier': ['error', { endOfLine: 'auto' }],
    },
  }
);
