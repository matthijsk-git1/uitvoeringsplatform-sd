import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { leesNormen } from './parameterinvoer-lezen.js';

// ADR-0048, optie 2A: één bestand met de landelijke bedragen, in de repository naast de bron.

const pad = new URL('../../../../../../infra/normen/inkomen.json', import.meta.url);
const TEKST = readFileSync(pad, 'utf8');
type Bestand = { normen: Record<string, unknown>[] };
const met = (wijzig: (b: Bestand) => void): string => {
  const bestand = JSON.parse(TEKST) as Bestand;
  wijzig(bestand);
  return JSON.stringify(bestand);
};
const eerste = (over: Record<string, unknown>) =>
  met((b) => {
    Object.assign(b.normen[0] ?? {}, over);
  });

describe('de landelijke bedragen lezen', () => {
  it('het bestand in de repository heeft de bedragen van B-076, in hele centen', () => {
    const gelezen = leesNormen(TEKST);
    if ('fouten' in gelezen) throw new Error(gelezen.fouten.join(', '));
    expect(gelezen.normen.map(({ naam, waarde, geldtVan, bron }) => [naam, waarde, geldtVan, bron])).toEqual([
      ['norm alleenstaande', 144_805, '2027-01-01', 'B-076'],
      ['vermogensgrens alleenstaande', 826_500, '2027-01-01', 'B-076'],
      ['norm gehuwden', 206_863, '2027-01-01', 'B-076'],
      ['vermogensgrens gehuwden', 1_653_000, '2027-01-01', 'B-076'],
      ['drempelbedrag', 18_100, '2027-01-01', 'B-076'],
    ]);
  });

  it.each([
    ['geen JSON', '{', 'het bestand is geen geldige JSON'],
    ['een bedrag met een komma', eerste({ waarde: 1448.05 }), 'normen.0.waarde: '],
    ['een onbekende naam', eerste({ naam: 'norm samenwonenden' }), 'normen.0.naam: '],
    ['een dag die niet bestaat', eerste({ geldtTotEnMet: '2027-06-31' }), 'normen.0.geldtTotEnMet: '],
    ['zonder bron uit het register', eerste({ bron: 'de krant' }), 'normen.0.bron: een bron uit het bronregister'],
    ['een interne bron', eerste({ bron: 'I-024' }), 'normen.0.bron: een bron uit het bronregister'],
    ['een onbekend veld', eerste({ opmerking: 'x' }), 'normen.0: '],
    ['een naam van een gemeente', eerste({ naam: 'draagkrachtpercentage', waarde: 1 }), 'is van niveau gemeente'],
    ['een naam te weinig', met((b) => b.normen.pop()), 'drempelbedrag ontbreekt'],
  ])('%s is een fout', (_, tekst, fout) => {
    const gelezen = leesNormen(tekst);
    expect('fouten' in gelezen ? gelezen.fouten.join('\n') : '').toContain(fout);
  });
});
