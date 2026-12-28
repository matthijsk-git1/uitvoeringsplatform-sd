import { describe, expect, it } from 'vitest';
import { MeldingBezet } from './melding-bezet.js';
import { databasefoutZonderInhoud, isQueryTeLang, vertaalLockTimeout } from './lock-timeout.js';

// ADR-0033, aanvulling 2026-11-14: alleen `55P03` wordt `MeldingBezet`; de rest gaat ongewijzigd door.

const pgFout = (code: string) =>
  Object.assign(new Error('canceling statement due to lock timeout: waarde uit de query'), { code, severity: 'ERROR' });

describe('vertaalLockTimeout', () => {
  it('55P03 wordt MeldingBezet, zonder de melding of de oorzaak van pg', async () => {
    const fout = await vertaalLockTimeout(() => Promise.reject(pgFout('55P03'))).catch((f: unknown) => f);
    expect(fout).toBeInstanceOf(MeldingBezet);
    expect((fout as Error).message).not.toContain('waarde uit de query');
    expect((fout as Error).cause).toBeUndefined();
  });

  it('een andere databasefout gaat ongewijzigd door, ook 23505', async () => {
    const anders = pgFout('23505');
    await expect(vertaalLockTimeout(() => Promise.reject(anders))).rejects.toBe(anders);
  });

  it('zonder fout: de uitkomst van het werk', async () => {
    await expect(vertaalLockTimeout(async () => 42)).resolves.toBe(42);
  });
});

describe('isQueryTeLang (AUD-049)', () => {
  it('alleen 57014, dat postgres geeft als het een query stopt', () => {
    expect(
      [pgFout('57014'), pgFout('55P03'), pgFout('23505'), new Error('57014'), '57014', null].map(isQueryTeLang),
    ).toEqual([true, false, false, false, false, false]);
  });
});

describe('databasefoutZonderInhoud', () => {
  const veilig = (fout: unknown) => databasefoutZonderInhoud(fout, 'zaakopslag');

  it('alleen de code en de naam van de beperking, niet de melding of de oorzaak', () => {
    const fout = veilig(
      Object.assign(pgFout('23503'), { constraint: 'melding_team_fkey', detail: 'waarde uit de rij' }),
    );
    expect(String(fout)).toBe('Error: Databasefout in de zaakopslag: 23503 melding_team_fkey');
    expect(fout?.cause).toBeUndefined();
    expect(Object.keys(fout ?? {})).toEqual([]);
  });

  it('een query die te lang duurde blijft herkenbaar, zodat het antwoord 503 is (AUD-049)', () => {
    const fout = veilig(pgFout('57014'));
    expect(isQueryTeLang(fout)).toBe(true);
    expect(String(fout)).toBe('Error: Databasefout in de zaakopslag: 57014');
    expect(fout?.cause).toBeUndefined();
  });

  it('null bij een fout die niet van postgres komt', () => {
    expect(
      [new Error('iets'), Object.assign(new Error('net'), { code: 'ECONNREFUSED' }), null, '57014'].map(veilig),
    ).toEqual([null, null, null, null]);
  });
});
