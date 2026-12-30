// ESLint for the web app (src/js/**, plus any inline script in src/*.html) and the repo's own JS tooling.
// mobile/ has its own config (Expo); generated and vendored files are ignored.
import js from '@eslint/js';
import html from 'eslint-plugin-html';
import globals from 'globals';
import { appGlobals } from './scripts/app-globals.mjs';

// The build concatenates src/js/** into ONE block scope (i18n/srcload.py), so a top-level
// name declared in one file is visible in the others. Lint each file as a script that sees
// every other file's top-level names as globals; no-undef still catches real typos.
const shared = appGlobals(import.meta.dirname);

export default [
  { ignores: ['dist/**', 'dist-accounts/**', 'mobile/**', 'android/**', 'design/**', 'marketing/**', 'reels/**', 'tests/out/**', 'node_modules/**', 'public/**'] },
  js.configs.recommended,
  {
    files: ['src/**/*.html', 'src/js/**/*.js'],
    plugins: { html },
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'script',
      globals: { ...globals.browser, pdfjsLib: 'readonly', NetoNative: 'readonly',
        // injected by i18n/build.py ahead of the app script: back/forward arrows for the current direction
        BK: 'readonly', FW: 'readonly', LANG: 'readonly', ACC: 'readonly', BUILD: 'readonly', ...shared },
    },
    rules: {
      eqeqeq: ['error', 'smart'],
      // top-level names are used across files, so only locals are checked here
      'no-unused-vars': ['error', { vars: 'local', args: 'none', caughtErrors: 'none' }],
      'no-redeclare': ['error', { builtinGlobals: false }],
      'no-empty': ['error', { allowEmptyCatch: true }],
      'prefer-const': 'error',
      'no-var': 'error',
    },
  },
  {
    files: ['src/admin/*.js'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'script', globals: { ...globals.browser, ACC: 'readonly' } },
  },
  {
    files: ['scripts/**/*.mjs', 'tests/**/*.mjs', 'eslint.config.mjs'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: globals.node },
  },
  {
    // Supabase edge functions: Deno, with the web's own globals
    files: ['supabase/functions/**/*.js'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: globals['shared-node-browser'] },
    rules: { 'no-unused-vars': ['error', { caughtErrors: 'none' }], 'no-empty': ['error', { allowEmptyCatch: true }] },
  },
];
