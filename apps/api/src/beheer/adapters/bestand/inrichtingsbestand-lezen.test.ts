import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { leesInrichtingsbestand } from './inrichtingsbestand-lezen.js';

// R-050: het inrichtingsbestand lezen en controleren (AUD-050), met het voorbeeld uit `infra/inrichting/`.

const VOORBEELD = readFileSync(new URL('../../../../../../infra/inrichting/polderveen.json', import.meta.url), 'utf8');

type Boom = Record<string, unknown>;
/** Het voorbeeld met één wijziging; `pad` met punten, zoals in de foutmelding. `undefined` haalt het veld weg. */
function met(pad: string, waarde: unknown): string {
  const boom = JSON.parse(VOORBEELD) as Boom;
  const delen = pad.split('.');
  const laatste = delen.pop() ?? '';
  const plek = delen.reduce((nu, deel) => nu[deel] as Boom, boom);
  if (waarde === undefined) delete plek[laatste];
  else plek[laatste] = waarde;
  return JSON.stringify(boom);
}
const foutenVan = (tekst: string): readonly string[] => {
  const gelezen = leesInrichtingsbestand(tekst, 'polderveen');
  return 'fouten' in gelezen ? gelezen.fouten : [];
};

describe('het inrichtingsbestand lezen (R-050, AUD-050)', () => {
  it('het voorbeeld klopt, en zonder laatste dag is er geen einde', () => {
    const gelezen = leesInrichtingsbestand(VOORBEELD, 'polderveen');
    expect(gelezen).toMatchObject({
      bestand: {
        gemeente: 'polderveen',
        voorzieningen: [{ product: { laatsteDag: '2030-12-31' } }, { product: { laatsteDag: null } }],
      },
    });
  });

  it.each<[string, unknown, string]>([
    ['instelling.gemeentecode', '998', 'instelling.gemeentecode: vier cijfers'],
    ['aanbieders.0.agbCode', '3', 'aanbieders.0.agbCode: acht cijfers'],
    ['aanbieders.0.laatsteDag', '31-12-2030', 'aanbieders.0.laatsteDag: een datum als JJJJ-MM-DD'],
    ['aanbieders.0.laatsteDag', '2030-02-30', 'aanbieders.0.laatsteDag: een datum als JJJJ-MM-DD'],
    ['aanbieders.0.naam', '  ', 'aanbieders.0.naam: mag niet leeg zijn'],
    ['voorzieningen.0.product.code', 'PH0123', 'voorzieningen.0.product.code: hoogstens vijf letters en cijfers'],
    ['bewaarcategorieen.0.nummer', 'acht', 'bewaarcategorieen.0.nummer: een nummer uit de selectielijst, zoals 8.1.1'],
  ])('%s met %j', (pad, waarde, fout) => {
    expect(foutenVan(met(pad, waarde))).toEqual([fout]);
  });

  it.each<[string, unknown]>([
    ['instelling.toets', undefined],
    ['instelling.jeugd', undefined],
    ['instelling.toets', 'soms'],
    ['instelling.voorbereiderMagVaststellen', 'nee'],
    ['bewaarcategorieen.0.jaren', 0],
    ['bewaarcategorieen.0.jaren', 15.5],
    ['bewaarcategorieen.4.weken', 0],
    ['bewaarcategorieen.4.resultaat', 'ingetrokken'],
    ['jeugdproducten.0.voorziening', 'jeugdhulp-anders'],
    ['teams.0.domein', 'schuldhulp'],
    ['instelling.inkomen.beleid', undefined],
    ['instelling.inkomen.beleid.0.waarde', 110.5],
    ['instelling.inkomen.beleid.0.naam', 'norm samenwonenden'],
    ['voorzieningen', []],
    ['verdeelregels.0.soort', 'wijk'],
    ['wijkteams', undefined],
    ['wijkteams.0.wijkcode', 'W-POLDER'],
    ['signaalgrenzen', undefined],
    ['signaalgrenzen.0.termijn', 'wmo'],
    ['signaalgrenzen.0.dagen', 7.5],
  ])('%s met %j is een fout op die plek', (pad, waarde) => {
    const gevonden = foutenVan(met(pad, waarde));
    expect(gevonden).toHaveLength(1);
    expect(gevonden[0]).toMatch(new RegExp(`^${pad.split('.').slice(0, 2).join('[.]')}`));
  });

  it('een onbekend veld is een fout, zodat een tikfout opvalt', () => {
    expect(foutenVan(met('instelling.toest', 'altijd'))).toEqual([expect.stringMatching(/^instelling: .*toest/)]);
  });

  it('geeft alle fouten tegelijk, ook die tussen onderdelen', () => {
    const boom = JSON.parse(met('voorzieningen.0.product.aanbieder', 'weg')) as Boom;
    expect(foutenVan(JSON.stringify({ ...boom, jeugdproducten: [] }))).toEqual([
      'voorziening hulp-bij-het-huishouden: aanbieder weg staat niet bij aanbieders',
      'jeugdproducten: minstens één, want de gemeente heeft een instelling voor jeugd',
    ]);
  });

  it('het bestand van een andere gemeente, en iets wat geen JSON is', () => {
    expect(leesInrichtingsbestand(VOORBEELD, 'vlietdorp')).toEqual({
      fouten: ['gemeente: het bestand is van polderveen, de opdracht is voor vlietdorp'],
    });
    expect(leesInrichtingsbestand('{', 'polderveen')).toEqual({ fouten: ['het bestand is geen geldige JSON'] });
  });
});
