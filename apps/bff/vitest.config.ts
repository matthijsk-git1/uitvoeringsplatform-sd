import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    exclude: ['src/**/*.integratie.test.ts', '**/node_modules/**', '**/dist/**'],
  },
});
