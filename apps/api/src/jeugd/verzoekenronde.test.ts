import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { alsTekst, Log } from '../log/log.js';
import { synthetischNummer } from '../testhulp/bsn.testhulp.js';
import type { Verwerkverslag } from './application/verzoeken-verwerken.js';
import { leesVerzoekeninterval, Verzoekenronde } from './verzoekenronde.js';

// De ronde die van ontvangen verzoeken zaken maakt (R-110; ADR-0058). Het ritme zelf staat in `wmo-melding/verdeelronde.test.ts`.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp', 'heuvelstad']);
const heuvelstad = parseGemeente('heuvelstad', ['vlietdorp', 'heuvelstad']);
const NUMMER = synthetischNummer();

let regels: string[];
let logboek: Log;
beforeEach(() => {
  vi.useFakeTimers();
  regels = [];
  const schrijf = (regel: string) => void regels.push(regel);
  logboek = new Log({ info: schrijf, waarschuwing: schrijf, fout: schrijf }, alsTekst);
});
afterEach(() => {
  vi.useRealTimers();
});

const maak = (ronde: (gemeente: GemeenteId) => Promise<Verwerkverslag>) =>
  new Verzoekenronde([vlietdorp, heuvelstad], { ronde }, 2, logboek);

describe('de ronde langs ontvangen verzoeken', () => {
  it('loopt na elk interval; valt één gemeente uit, dan gaat de andere door, en de log noemt nooit inhoud', async () => {
    const fout = new Error(`waarde ${NUMMER}`);
    const ronde = maak(async (gemeente) => {
      if (gemeente === vlietdorp) throw fout;
      return { zaken: 2, zonderZaak: 1, mislukt: [{ bericht: 'JO-9', fout }] };
    });
    ronde.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(2000);
    await ronde.onModuleDestroy();
    expect(regels).toHaveLength(3);
    expect(regels[0]).toContain('vlietdorp: ronde langs ontvangen verzoeken mislukt');
    expect(regels[1]).toContain('heuvelstad: verzoeken verwerkt (zaken 2, zonder zaak 1)');
    expect(regels[2]).toContain('heuvelstad: verwerken van verzoek JO-9 mislukt');
    expect(regels.join()).not.toContain(NUMMER);
  });

  it('niets te doen geeft geen logregel', async () => {
    await maak(async () => ({ zaken: 0, zonderZaak: 0, mislukt: [] })).ronde();
    expect(regels).toEqual([]);
  });

  it.each([
    [undefined, 60],
    ['', 60],
    ['1', 1],
  ])('leest het interval uit %j', (waarde, seconden) => {
    expect(leesVerzoekeninterval({ JEUGDVERZOEKEN_INTERVAL_SECONDEN: waarde })).toBe(seconden);
  });

  it.each(['0', '-1', '1.5', 'x', '100000'])('weigert het interval %j', (waarde) => {
    expect(() => leesVerzoekeninterval({ JEUGDVERZOEKEN_INTERVAL_SECONDEN: waarde })).toThrow('geheel getal');
  });
});
