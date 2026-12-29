import { describe, expect, it } from 'vitest';
import { laatsteWijzigingen, ONDERDELEN } from './inrichting.js';

const op = (dag: string) => new Date(`${dag}T10:00:00Z`);

describe('wanneer een onderdeel van de inrichting voor het laatst veranderde (R-050, AUD-014)', () => {
  it('zonder wijzigingen: van elk onderdeel onbekend', () => {
    expect(laatsteWijzigingen([])).toEqual(Object.fromEntries(ONDERDELEN.map((o) => [o, null])));
  });

  it('de toets, de ondertekening en het melden staan in één tabel, en hebben elk een eigen datum', () => {
    const datums = laatsteWijzigingen([
      { tabel: 'gemeente_instelling', veld: 'toets', tijdstip: op('2026-11-02') },
      { tabel: 'gemeente_instelling', veld: 'voorbereider_mag_vaststellen', tijdstip: op('2026-11-03') },
      { tabel: 'gemeente_instelling', veld: 'jeugd_mandaatbesluit', tijdstip: op('2026-11-05') },
      { tabel: 'gemeente_instelling', veld: 'functie', tijdstip: op('2026-11-04') },
      { tabel: 'gemeente_instelling', veld: 'gemeentecode', tijdstip: op('2026-11-06') },
      // Welk team nieuwe zaken krijgt, staat bij de teams (R-023), en telt hier niet.
      { tabel: 'gemeente_instelling', veld: 'wmo_team', tijdstip: op('2026-11-09') },
    ]);
    expect([datums.toets, datums.ondertekening, datums.melden, datums.voorzieningen]).toEqual([
      op('2026-11-03'),
      op('2026-11-05'),
      op('2026-11-06'),
      null,
    ]);
  });

  it('een onderdeel uit twee tabellen heeft de laatste van de twee', () => {
    const datums = laatsteWijzigingen([
      { tabel: 'voorziening_product', veld: null, tijdstip: op('2026-11-02') },
      { tabel: 'jeugdproduct', veld: null, tijdstip: op('2026-11-04') },
      { tabel: 'verdeelregel_wijk', veld: null, tijdstip: op('2026-11-08') },
      { tabel: 'verdeelregel', veld: null, tijdstip: op('2026-11-07') },
      { tabel: 'signaalgrens', veld: null, tijdstip: op('2026-11-09') },
    ]);
    expect([datums.producten, datums.verdeelregels, datums.aanbieders, datums.signaalgrenzen]).toEqual([
      op('2026-11-04'),
      op('2026-11-08'),
      null,
      op('2026-11-09'),
    ]);
  });
});
