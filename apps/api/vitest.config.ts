import { defineConfig } from 'vitest/config';

// Unittests: zonder database. Integratietests draaien apart (vitest.integratie.config.ts).
// Na een volledige run valt hij om als een route van de API geen test over HTTP heeft (.claude/rules/testen.md).
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    exclude: ['src/**/*.integratie.test.ts', '**/node_modules/**', '**/dist/**'],
    globalSetup: ['src/testhulp/routecontrole-na-afloop.testhulp.ts'],
    setupFiles: ['src/testhulp/verzoeken-vastleggen.testhulp.ts'],
  },
});
