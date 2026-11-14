import { defineConfig } from 'vitest/config';

// De bouwstenen draaien in de browser; hun tests in jsdom, zoals de componenttests van de apps.
export default defineConfig({
  test: { environment: 'jsdom' },
});
