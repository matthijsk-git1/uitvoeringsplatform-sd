import { describe, expect, it } from 'vitest';
import { parseGemeente } from '../gemeente/gemeente.js';
import type { Inwoner } from '../personen/application/inwoner.js';
import { parseBsn } from '../personen/domain/koppelen.js';
import { TESTBSN_A } from '../testhulp/bsn.testhulp.js';
import { type Berichtenbron, Postvak } from './postvak.js';

// De berichten van de Wmo en Jeugd in één lijst (ADR-0031, aanvulling 2026-12-22). Wie wat mag zien, toetst elk domein zelf
// (berichten.test.ts en ouderroute.test.ts).
const INWONER: Inwoner = {
  id: 'sub-1',
  gemeente: parseGemeente('vlietdorp', ['vlietdorp']),
  rollen: ['inwoner'],
  bsn: parseBsn(TESTBSN_A),
};

function bron(domein: Berichtenbron['domein'], berichten: Record<string, string>) {
  const geopend: string[] = [];
  return {
    domein,
    geopend,
    kent: async (_gemeente: unknown, id: string) => id in berichten,
    lijst: async () => Object.entries(berichten).map(([id, toegankelijkOp]) => ({ id, toegankelijkOp })),
    inzien: async (_inwoner: unknown, id: string) => {
      geopend.push(id);
      if (!(id in berichten)) throw new Error(`geweigerd door ${domein}`);
      return { id };
    },
  };
}

describe('het postvak', () => {
  const wmo = bron('wmo', { 'W-1': '2027-01-01T09:00:00.000Z', 'W-2': '2027-03-01T09:00:00.000Z' });
  const jeugd = bron('jeugd', { 'J-1': '2027-02-01T09:00:00.000Z' });
  const postvak = new Postvak(wmo, jeugd);

  it('één lijst, nieuwste eerst, met het domein', async () => {
    expect((await postvak.lijst(INWONER)).map((b) => [(b as unknown as { id: string }).id, b.domein])).toEqual([
      ['W-2', 'wmo'],
      ['J-1', 'jeugd'],
      ['W-1', 'wmo'],
    ]);
  });

  it('openen gaat alleen naar het domein dat het bericht kent; wat niemand kent, weigert het eerste', async () => {
    expect(await postvak.inzien(INWONER, 'J-1')).toEqual({ id: 'J-1', domein: 'jeugd' });
    expect(await postvak.inzien(INWONER, 'W-1')).toEqual({ id: 'W-1', domein: 'wmo' });
    await expect(postvak.inzien(INWONER, 'X-1')).rejects.toThrow('geweigerd door wmo');
    expect([wmo.geopend, jeugd.geopend]).toEqual([['W-1', 'X-1'], ['J-1']]);
  });
});
