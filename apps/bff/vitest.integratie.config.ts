import { defineConfig } from 'vitest/config';

// Integratietests tegen de echte Keycloak en API (job omgeving, scripts/ci/test-omgeving.sh).
export default defineConfig({
  test: {
    include: ['src/**/*.integratie.test.ts'],
    fileParallelism: false,
    testTimeout: 30_000,
  },
});
