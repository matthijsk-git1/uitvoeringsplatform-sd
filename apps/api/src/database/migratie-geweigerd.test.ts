import { describe, expect, it } from 'vitest';
import { MigratieGeweigerd, tekstBijMigratiefout } from './migratie-geweigerd.js';

describe('tekstBijMigratiefout (ADR-0003, aanvulling 2026-12-04)', () => {
  it('toont de tekst van een migratie die bewust weigert, met de interne ID', () => {
    const fout = new MigratieGeweigerd('migratie 0018: 1 taken ... Taken: T-1 (melding M-1)');
    expect(fout.name).toBe('MigratieGeweigerd');
    expect(tekstBijMigratiefout(fout)).toBe('migratie mislukt: migratie 0018: 1 taken ... Taken: T-1 (melding M-1)');
  });

  it('toont van een andere fout niets van de melding: die kan een waarde uit de database bevatten', () => {
    const fout = new Error('duplicate key value violates unique constraint: Key (bsn)=(999990019)');
    expect(tekstBijMigratiefout(fout)).toBe('migratie mislukt');
    expect(tekstBijMigratiefout('tekst')).toBe('migratie mislukt');
  });
});
