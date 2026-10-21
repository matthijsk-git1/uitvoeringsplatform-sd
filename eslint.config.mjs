// Eén lintconfig voor de hele monorepo (ADR-0010).
import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const DOMEINLAAG = ['apps/*/src/**/domain/**/*.{ts,tsx}', 'packages/*/src/**/domain/**/*.{ts,tsx}'];
const GEEN_FRAMEWORK =
  'De domeinlaag importeert geen framework of infrastructuur, alleen bestanden binnen domain/ (ADR-0001). Uitzonderingen alleen via een ADR.';
const GEEN_KLOK = 'De domeinlaag leest nooit zelf de klok; geef een peildatum mee (.claude/rules/domein.md).';

export default defineConfig(
  { ignores: ['**/dist/**', '**/node_modules/**', '**/coverage/**'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ['**/*.{js,mjs,ts,tsx}'],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    files: ['apps/werkplek/src/**/*.{ts,tsx}', 'apps/portaal/src/**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser } },
  },
  {
    files: DOMEINLAAG,
    // Tests naast de domeincode zijn geen domeincode; ze mogen vitest en node:fs gebruiken.
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { regex: '^(?!\\.{1,2}/)', message: GEEN_FRAMEWORK },
            { regex: '(^|/)adapters(/|$)', message: GEEN_FRAMEWORK },
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        { selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']", message: GEEN_KLOK },
        { selector: "NewExpression[callee.name='Date'][arguments.length=0]", message: GEEN_KLOK },
      ],
    },
  },
);
