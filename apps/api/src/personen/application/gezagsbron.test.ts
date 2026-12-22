import { describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { TESTBSN_A } from '../../testhulp/bsn.testhulp.js';
import { parseBsn } from '../domain/koppelen.js';
import { type Gezagsbron, GezagsbronNietBereikbaar, metTijdslimiet } from './gezagsbron.js';

const GEMEENTE = parseGemeente('vlietdorp', ['vlietdorp']);
const BSN = parseBsn(TESTBSN_A);

const bron = (antwoord: () => Promise<never[]>): Gezagsbron => ({
  naam: 'test',
  gezagOver: async () => (await antwoord())[0],
  kinderenVan: antwoord,
});

describe('metTijdslimiet (ADR-0043: dicht als de bron niet antwoordt)', () => {
  it('geeft het antwoord van de bron door, met haar naam', async () => {
    const met = metTijdslimiet(
      bron(async () => []),
      50,
    );

    expect(met.naam).toBe('test');
    expect(await met.kinderenVan(GEMEENTE, BSN)).toEqual([]);
    expect(await met.gezagOver(GEMEENTE, BSN)).toBeUndefined();
  });

  it('een bron die te lang nadenkt, telt als niet bereikbaar', async () => {
    const met = metTijdslimiet(
      bron(() => new Promise(() => {})),
      10,
    );

    await expect(met.kinderenVan(GEMEENTE, BSN)).rejects.toBeInstanceOf(GezagsbronNietBereikbaar);
    await expect(met.gezagOver(GEMEENTE, BSN)).rejects.toBeInstanceOf(GezagsbronNietBereikbaar);
  });

  it('elke andere fout ook, zonder de tekst van de bron: daar kan een BSN in staan', async () => {
    const met = metTijdslimiet(
      bron(async () => {
        throw new Error(`geen antwoord voor ${BSN}`);
      }),
      50,
    );

    const fout = await met.kinderenVan(GEMEENTE, BSN).catch((f: unknown) => f);

    expect(fout).toBeInstanceOf(GezagsbronNietBereikbaar);
    expect((fout as Error).message).not.toContain(BSN);
    expect((fout as Error).cause).toBeUndefined();
  });
});
