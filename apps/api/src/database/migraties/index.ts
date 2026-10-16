import type { Migration, MigrationProvider } from 'kysely/migration';
import * as m0001 from './0001-melding-en-audit.js';
import * as m0002 from './0002-index-toewijzing.js';

// Statisch geïmporteerd, zodat de migraties ook na tsc werken (geen bestanden lezen van schijf).
const alle: Record<string, Migration> = {
  '0001-melding-en-audit': m0001,
  '0002-index-toewijzing': m0002,
};

export const migraties: MigrationProvider = {
  getMigrations: async () => alle,
};
