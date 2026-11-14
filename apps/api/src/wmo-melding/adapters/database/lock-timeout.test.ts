import { describe, expect, it } from 'vitest';
import { MeldingBezet } from '../../application/melding-bezet.js';
import { vertaalLockTimeout } from './lock-timeout.js';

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
