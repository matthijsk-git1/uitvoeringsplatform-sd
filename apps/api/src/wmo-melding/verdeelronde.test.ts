import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { alsTekst, Log } from '../log/log.js';
import { synthetischNummer } from '../testhulp/bsn.testhulp.js';
import type { Rondeverslag } from './application/onverdeeld-verdelen.js';
import { Verdeelronde } from './verdeelronde.js';

// De ronde langs onverdeelde meldingen in het proces van de API (ADR-0027, aanvulling 2026-12-25; AUD-045).
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp', 'heuvelstad']);
const heuvelstad = parseGemeente('heuvelstad', ['vlietdorp', 'heuvelstad']);
const NUMMER = synthetischNummer();
const LEEG: Rondeverslag = { verdeeld: [], mislukt: [] };

let regels: string[];
let logboek: Log;

const maak = (ronde: (gemeente: GemeenteId) => Promise<Rondeverslag>) =>
  new Verdeelronde([vlietdorp, heuvelstad], { ronde }, logboek);

beforeEach(() => {
  vi.useFakeTimers();
  regels = [];
  const schrijf = (regel: string) => void regels.push(regel);
  logboek = new Log({ info: schrijf, waarschuwing: schrijf, fout: schrijf }, alsTekst);
});
afterEach(() => {
  vi.useRealTimers();
});

describe('de ronde langs onverdeelde meldingen', () => {
  it('elke vijf minuten langs alle gemeenten; niets te doen geeft geen logregel', async () => {
    const gezien: string[] = [];
    const ronde = maak(async (gemeente) => (gezien.push(gemeente), LEEG));

    ronde.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(5 * 60_000 - 1);
    expect(gezien).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(gezien).toEqual(['vlietdorp', 'heuvelstad']);
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(gezien).toEqual(['vlietdorp', 'heuvelstad', 'vlietdorp', 'heuvelstad']);

    await ronde.onModuleDestroy();
    expect(regels).toEqual([]);
  });

  it('valt één gemeente uit, dan gaat de andere door; in de log de gemeente, nummers en de soort fout, nooit inhoud', async () => {
    const fout = Object.assign(new Error(`waarde (bsn)=(${NUMMER})`), { name: 'error', code: '40P01' });
    const ronde = maak(async (gemeente) => {
      if (gemeente === vlietdorp) throw fout;
      return { verdeeld: ['M-1', 'M-2'], mislukt: [{ bericht: 'M-3', fout }] };
    });

    await ronde.ronde();

    expect(regels).toEqual([
      'vlietdorp: ronde langs onverdeelde meldingen mislukt: error (40P01)',
      'heuvelstad: alsnog verdeeld na een mislukte poging: 2',
      'heuvelstad: verdelen van melding M-3 mislukt: error (40P01)',
    ]);
    expect(regels.join()).not.toContain(NUMMER);
  });

  it('een trage ronde krijgt er geen tweede naast zich, en het afsluiten wacht op haar en start geen nieuwe', async () => {
    const gezien: string[] = [];
    let klaar: () => void = () => undefined;
    const ronde = maak(async (gemeente) => {
      gezien.push(gemeente);
      await new Promise<void>((los) => (klaar = los));
      return LEEG;
    });
    ronde.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(30 * 60_000);
    expect(gezien).toEqual(['vlietdorp']);

    let afgesloten = false;
    const sluiten = ronde.onModuleDestroy().then(() => (afgesloten = true));
    await vi.advanceTimersByTimeAsync(0);
    expect(afgesloten).toBe(false);
    klaar();
    await sluiten;

    await vi.advanceTimersByTimeAsync(30 * 60_000);
    // Heuvelstad komt niet meer aan de beurt: het proces stopt.
    expect(gezien).toEqual(['vlietdorp']);
    expect(vi.getTimerCount()).toBe(0);
  });
});
