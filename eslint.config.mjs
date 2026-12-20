import { fixupConfigRules } from '@eslint/compat';
import { FlatCompat } from '@eslint/eslintrc';
import js from '@eslint/js';
import prettier from 'eslint-plugin-prettier';
import { defineConfig } from 'eslint/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const compat = new FlatCompat({
  baseDirectory: __dirname,
  recommendedConfig: js.configs.recommended,
  allConfig: js.configs.all,
});

export default defineConfig([
  {
    extends: fixupConfigRules(compat.extends('@react-native', 'prettier')),
    plugins: { prettier },
    rules: {
      'react/react-in-jsx-scope': 'off',
      'prettier/prettier': 'error',
      'react-hooks/exhaustive-deps': [
        'warn',
        {
          additionalHooks: '(useFrameProcessor)',
        },
      ],
    },
  },
  {
    // Modules import each other directly. The index only re-exports the
    // public API, and tests import it like a consumer would.
    files: ['src/**'],
    ignores: ['src/__tests__/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^\\.{1,2}(/index)?$',
              message: 'Import from the module that defines it, not the index.',
            },
          ],
        },
      ],
    },
  },
  {
    languageOptions: {
      parserOptions: {
        ecmaVersion: 2020,
      },
    },
  },
  {
    ignores: ['.yarn/', 'node_modules/', 'lib/', '**/.harness/'],
  },
]);
