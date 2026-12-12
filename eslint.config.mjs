// ESLint for the web app (the <script> inside src/index.html) and the repo's own JS tooling.
// mobile/ has its own config (Expo); generated and vendored files are ignored.
import js from '@eslint/js';
import html from 'eslint-plugin-html';
import globals from 'globals';

export default [
  { ignores: ['dist/**', 'mobile/**', 'android/**', 'design/**', 'marketing/**', 'reels/**', 'tests/out/**', 'node_modules/**'] },
  js.configs.recommended,
  {
    files: ['src/**/*.html'],
    plugins: { html },
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'script',
      globals: { ...globals.browser, pdfjsLib: 'readonly', NetoNative: 'readonly',
        // injected by i18n/build.py ahead of the app script: back/forward arrows for the current direction
        BK: 'readonly', FW: 'readonly' },
    },
    rules: {
      eqeqeq: ['error', 'smart'],
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }],
      'no-empty': ['error', { allowEmptyCatch: true }],
      'prefer-const': 'error',
      'no-var': 'error',
    },
  },
  {
    files: ['scripts/**/*.mjs', 'eslint.config.mjs'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: globals.node },
  },
];
