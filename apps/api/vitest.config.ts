import { defineConfig } from 'vitest/config';

// Unittests: zonder database. Integratietests draaien apart (vitest.integratie.config.ts).
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    exclude: ['src/**/*.integratie.test.ts', '**/node_modules/**', '**/dist/**'],
  },
});
