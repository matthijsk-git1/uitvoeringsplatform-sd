import { defineConfig } from 'vitest/config';

// Integratietests tegen een echte database (job omgeving, scripts/ci/test-omgeving.sh).
// Vereist DB_HOST, DB_PORT, GEMEENTEN, APP_<NAAM>_PASSWORD, POSTGRES_ADMIN_USER en _PASSWORD, en voor
// de objectopslag (ADR-0030) OBJECTOPSLAG_URL, OBJECTOPSLAG_BEHEER_PASSWORD en OBJECTOPSLAG_APP_<NAAM>_PASSWORD,
// en voor de kennisgever (ADR-0031) KENNISGEVER_<NAAM>_PASSWORD, SMTP_HOST, SMTP_PORT en MAILPIT_URL, en voor het
// beheer (ADR-0035) TEAMBEHEER_<NAAM>_PASSWORD.
export default defineConfig({
  test: {
    include: ['src/**/*.integratie.test.ts'],
    fileParallelism: false,
    testTimeout: 30_000,
  },
});
