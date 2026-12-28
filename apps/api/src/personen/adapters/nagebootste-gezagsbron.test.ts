import { describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { GezagsbronNietBereikbaar } from '../application/gezagsbron.js';
import { GEZAGSANTWOORDEN } from '../domain/gezag.js';
import { parseBsn } from '../domain/koppelen.js';
import { type Gezagsaanwijzing, NagebootsteGezagsbron } from './nagebootste-gezagsbron.js';
import { TESTINWONERS, TESTKINDEREN } from './testinwoners.js';

// De nagebootste gezagsbron (ADR-0043; R-039). Kyona is het kind van Karolien (met gezag) en Karel (zonder).
const namen = ['vlietdorp', 'heuvelstad'];
const VLIETDORP = parseGemeente('vlietdorp', namen);
const HEUVELSTAD = parseGemeente('heuvelstad', namen);
const KYONA = parseBsn(TESTKINDEREN.kyona.bsn);
const KAROLIEN = parseBsn(TESTINWONERS.karolien.bsn);
const KAREL = parseBsn(TESTINWONERS.karel.bsn);
const EENHOOFDIG = {
  kind: KYONA,
  antwoord: 'eenhoofdig ouderlijk gezag',
  gezagsdragers: [KAROLIEN],
  inOnderzoek: false,
};

const met = (...rijen: Gezagsaanwijzing[]) =>
  new NagebootsteGezagsbron(async (gemeente) => (gemeente === VLIETDORP ? rijen : []));
const lijst = (naam: 'karolien' | 'karel') => TESTINWONERS[naam].persoonslijst;
const kind = TESTKINDEREN.kyona.persoonslijst;

describe('de nagebootste gezagsbron', () => {
  it('zonder aanwijzing: het gezag uit de testset; Karolien heeft het, Karel niet', async () => {
    const bron = new NagebootsteGezagsbron();

    expect(await bron.gezagOver(VLIETDORP, KYONA)).toEqual(EENHOOFDIG);
    expect(await bron.kinderenVan(VLIETDORP, KAROLIEN)).toEqual([EENHOOFDIG]);
    expect(await bron.kinderenVan(VLIETDORP, KAREL)).toEqual([]);
    expect(await bron.gezagOver(VLIETDORP, KAREL)).toBeUndefined();
  });

  it('Edwina en Ewald hebben samen het gezag over Esmee, en de bron noemt ze bij elk van beiden', async () => {
    const bron = new NagebootsteGezagsbron();
    const [edwina, ewald] = [parseBsn(TESTINWONERS.edwina.bsn), parseBsn(TESTINWONERS.ewald.bsn)];
    const over = {
      kind: parseBsn(TESTKINDEREN.esmee.bsn),
      antwoord: 'gezamenlijk ouderlijk gezag',
      gezagsdragers: [edwina, ewald],
      inOnderzoek: false,
    };

    expect(await bron.kinderenVan(VLIETDORP, edwina)).toEqual([over]);
    expect(await bron.kinderenVan(VLIETDORP, ewald)).toEqual([over]);
  });

  it('een andere gemeente kent het kind niet (V-J23)', async () => {
    const bron = new NagebootsteGezagsbron();

    expect(await bron.gezagOver(HEUVELSTAD, KYONA)).toBeUndefined();
    expect(await bron.kinderenVan(HEUVELSTAD, KAROLIEN)).toEqual([]);
  });

  it.each(GEZAGSANTWOORDEN)('met een aanwijzing zegt ze wat er staat: %s', async (antwoord) => {
    const bron = met({ kind, antwoord, gezagsdragers: [lijst('karel')], inOnderzoek: false });

    const verwacht = { kind: KYONA, antwoord, gezagsdragers: [KAREL], inOnderzoek: false };
    expect(await bron.gezagOver(VLIETDORP, KYONA)).toEqual(verwacht);
    expect(await bron.kinderenVan(VLIETDORP, KAREL)).toEqual([verwacht]);
    expect(await bron.kinderenVan(VLIETDORP, KAROLIEN)).toEqual([]);
  });

  it('zegt de aanwijzing dat het gezag in onderzoek is, dan zegt de bron dat erbij (B-071)', async () => {
    const bron = met({
      kind,
      antwoord: 'eenhoofdig ouderlijk gezag',
      gezagsdragers: [lijst('karolien')],
      inOnderzoek: true,
    });

    expect(await bron.gezagOver(VLIETDORP, KYONA)).toEqual({ ...EENHOOFDIG, inOnderzoek: true });
  });

  it('niet bereikbaar: een fout, voor het kind en voor wie erbij staat', async () => {
    const bron = met({ kind, antwoord: 'niet bereikbaar', gezagsdragers: [lijst('karolien')], inOnderzoek: false });

    await expect(bron.gezagOver(VLIETDORP, KYONA)).rejects.toBeInstanceOf(GezagsbronNietBereikbaar);
    await expect(bron.kinderenVan(VLIETDORP, KAROLIEN)).rejects.toBeInstanceOf(GezagsbronNietBereikbaar);
  });

  it('een aanwijzing over een onbekende persoon geeft geen half antwoord', async () => {
    const bron = met({ kind, antwoord: 'eenhoofdig ouderlijk gezag', gezagsdragers: ['Lg99_999'], inOnderzoek: false });

    await expect(bron.gezagOver(VLIETDORP, KYONA)).rejects.toBeInstanceOf(GezagsbronNietBereikbaar);
  });
});
