import { defineConfig } from 'vitest/config';

// Integratietests tegen een echte database (job omgeving, scripts/ci/test-omgeving.sh).
// Vereist DB_HOST, DB_PORT, GEMEENTEN, APP_<NAAM>_PASSWORD, POSTGRES_ADMIN_USER en _PASSWORD.
export default defineConfig({
  test: {
    include: ['src/**/*.integratie.test.ts'],
    fileParallelism: false,
    testTimeout: 30_000,
  },
});
