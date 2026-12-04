// Eén lintconfig voor de hele monorepo (ADR-0010).
import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const DOMEINLAAG = ['apps/*/src/**/domain/**/*.{ts,tsx}', 'packages/*/src/**/domain/**/*.{ts,tsx}'];
const GEEN_FRAMEWORK =
  'De domeinlaag importeert geen framework of infrastructuur, alleen bestanden binnen domain/ (ADR-0001). Uitzonderingen alleen via een ADR.';
const GEEN_KLOK = 'De domeinlaag leest nooit zelf de klok; geef een peildatum mee (.claude/rules/domein.md).';
const STRIPPEN =
  'Node voert het schermenboek uit door de typen te strippen: geen enum, namespace, parameter property, import = of <T>-cast.';
const PERSONEN_VIA_POORT =
  'De tabellen persoon en herkomst zijn van de module personen; gebruik de poort Personenopslag (ADR-0001, ADR-0025 aanvulling 2026-10-27).';

export default defineConfig(
  { ignores: ['**/dist/**', '**/node_modules/**', '**/coverage/**'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ['**/*.{js,mjs,ts,tsx}'],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    files: [
      'apps/werkplek/src/**/*.{ts,tsx}',
      'apps/portaal/src/**/*.{ts,tsx}',
      'packages/design-system/src/**/*.{ts,tsx}',
    ],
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
  {
    // Alleen de adapter van personen, de migraties en het herstel raken de tabellen persoon en herkomst. Het herstel
    // zet de hele database terug, zoals de migraties (ADR-0025, aanvulling 2026-12-04). De domeinlaag valt erbuiten:
    // die heeft een eigen no-restricted-syntax (hierboven), en een tweede blok zou die vervangen. Tests mogen de
    // tabel lezen om de toestand te toetsen. Ook een rauwe query met sql`...` telt (#279).
    files: ['apps/api/src/**/*.ts'],
    ignores: [
      'apps/api/src/personen/adapters/**',
      'apps/api/src/database/migraties/**',
      'apps/api/src/database/herstel.ts',
      '**/domain/**',
      '**/*.test.ts',
    ],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'CallExpression[callee.property.name=/^(selectFrom|insertInto|updateTable|deleteFrom|mergeInto|innerJoin|leftJoin|rightJoin|fullJoin)$/][arguments.0.value=/^(persoon|herkomst)(\\s|$)/]',
          message: PERSONEN_VIA_POORT,
        },
        {
          selector:
            "TaggedTemplateExpression[tag.name='sql'] TemplateElement[value.raw=/\\b(from|join|into|update|table)\\s+(\\w+\\.)?\x22?(persoon|herkomst)\\b/i]",
          message: PERSONEN_VIA_POORT,
        },
      ],
    },
  },
  {
    // Alle log van de API, de kennisgever en de migraties gaat via apps/api/src/log/log.ts, met de gemeente
    // (ADR-0003, aanvulling 2026-11-12 en 2026-12-04), en die van de BFF via apps/bff/src/log/log.ts (besluit B9).
    // Alleen die twee en de stopregel van de kennisgever schrijven naar console, elk met een eslint-disable en een
    // reden. Tests mogen console bespioneren.
    files: ['apps/api/src/**/*.ts', 'apps/bff/src/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: { 'no-console': 'error' },
  },
  {
    // Node voert tests/schermenboek/ uit met alleen het strippen van typen. De tsconfig daar kan geen
    // erasableSyntaxOnly aan: hij volgt de imports naar apps/*/src/, en die halen het niet (de haken van
    // start.mjs zetten ze om). Daarom bewaakt deze regel de eigen bestanden van het schermenboek.
    files: ['tests/schermenboek/**/*.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...[
          'TSEnumDeclaration',
          'TSParameterProperty',
          'TSModuleDeclaration[declare!=true][kind!="global"]',
          'TSImportEqualsDeclaration',
          'TSExportAssignment',
          'TSTypeAssertion',
        ].map((selector) => ({ selector, message: STRIPPEN })),
      ],
    },
  },
);
