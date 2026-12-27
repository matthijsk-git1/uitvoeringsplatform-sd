import { describe, expect, it } from 'vitest';
import { parseGemeente } from '../gemeente/gemeente.js';
import { kalenderdatum } from '../kalender/domain/kalenderdatum.js';
import { NormenBijwerken, type Normenopslag } from './application/normen-bijwerken.js';
import type { Parameterinvoer } from './domain/parameterinvoer.js';
import type { Parameterrij } from './domain/parameters.js';
import { rij, VLIETDORP } from './domain/parameters.testhulp.js';
import { leesNormenopdracht, normenregels } from './normen-opdracht.js';

// ADR-0048, optie 2A: het commando `normen`. De database erbij staat in `scripts/ci/test-inrichten.sh`.

const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const NAMEN = ['norm alleenstaande', 'vermogensgrens alleenstaande', 'drempelbedrag'];
const NORMEN: readonly Parameterinvoer[] = VLIETDORP.filter((r) => NAMEN.includes(r.naam)).map(
  ({ naam, waarde, geldtVan, geldtTotEnMet, bron }) => ({ naam, waarde, geldtVan, geldtTotEnMet, bron }),
);

class Geheugen implements Normenopslag {
  readonly alleenLezen: boolean[] = [];
  readonly geschreven: Parameterinvoer[] = [];
  constructor(private readonly nu: readonly Parameterrij[]) {}
  transactie: Normenopslag['transactie'] = (_gemeente, alleenLezen, werk) => {
    this.alleenLezen.push(alleenLezen);
    return werk({
      staand: () => Promise.resolve(this.nu),
      voegToe: (rijen) => {
        this.geschreven.push(...rijen);
        return Promise.resolve();
      },
    });
  };
}
const ronde = async (nu: readonly Parameterrij[], dag: string, voerUit: boolean) => {
  const opslag = new Geheugen(nu);
  const verslag = await new NormenBijwerken(opslag).ronde(vlietdorp, NORMEN, kalenderdatum(dag), voerUit);
  return { opslag, regels: normenregels(verslag) };
};

describe('de opdracht', () => {
  it('een bestand; alleen met --voer-uit verandert er iets', () => {
    expect(leesNormenopdracht(['n.json'])).toEqual({ bestand: 'n.json', voerUit: false });
    expect(leesNormenopdracht(['n.json', '--voer-uit'])).toEqual({ bestand: 'n.json', voerUit: true });
  });

  it.each([
    [[]],
    [['--voer-uit']],
    [['n.json', 'm.json']],
    [['n.json', '--voeruit']],
    [['n', '--voer-uit', '--voer-uit']],
  ])('%j is geen opdracht', (argumenten) => {
    expect(leesNormenopdracht(argumenten)).toBeUndefined();
  });
});

describe('de landelijke bedragen bijwerken', () => {
  it('een proef schrijft niets, en vraagt een transactie die alleen leest', async () => {
    const { opslag, regels } = await ronde([], '2027-02-01', false);
    expect(opslag.alleenLezen).toEqual([true]);
    expect(opslag.geschreven).toEqual([]);
    expect(regels).toEqual([
      'proef: er verandert niets; met --voer-uit wel',
      'zou toevoegen norm alleenstaande van 2027-01-01 tot en met 2027-06-30: € 1.448,05, bron B-076',
      'zou toevoegen vermogensgrens alleenstaande van 2027-01-01 tot en met 2027-06-30: € 8.265,00, bron B-076',
      'zou toevoegen drempelbedrag van 2027-01-01 tot en met 2027-06-30: € 181,00, bron B-076',
      'klaar: zou toevoegen 3, ongewijzigd 0',
    ]);
  });

  it('met voerUit precies wat ontbreekt, en bij een correctie wat er tot nu toe telde', async () => {
    const fout = VLIETDORP.map((r) => (r.naam === 'norm alleenstaande' ? { ...r, waarde: 144_508 } : r));
    const { opslag, regels } = await ronde(fout, '2027-02-01', true);
    expect(opslag.alleenLezen).toEqual([false]);
    expect(opslag.geschreven).toEqual([NORMEN[0]]);
    expect(regels).toEqual([
      'toegevoegd norm alleenstaande van 2027-01-01 tot en met 2027-06-30: € 1.448,05, bron B-076; ' +
        'vervangt 2027-01-01 tot en met 2027-06-30: € 1.445,08, bron B-076',
      'klaar: toegevoegd 1, ongewijzigd 2',
    ]);
  });

  it('nog een keer verandert niets', async () => {
    const { opslag, regels } = await ronde(VLIETDORP, '2027-02-01', true);
    expect(opslag.geschreven).toEqual([]);
    expect(regels).toEqual(['klaar: toegevoegd 0, ongewijzigd 3']);
  });

  it('noemt wat er binnen dertig dagen afloopt, ook van de gemeente zelf', async () => {
    const heelJaar = VLIETDORP.map((r) =>
      r.naam === 'norm alleenstaande' || r.naam === 'draagkrachtperiode'
        ? r
        : { ...r, geldtTotEnMet: kalenderdatum('2027-12-31') },
    );
    const { regels } = await ronde(heelJaar, '2027-06-10', false);
    expect(regels.filter((r) => r.startsWith('let op'))).toEqual([
      'let op: norm alleenstaande loopt af op 2027-06-30; daarna wordt er niet meer gerekend',
      'let op: draagkrachtperiode loopt af op 2027-06-30; daarna wordt er niet meer gerekend',
    ]);
  });

  it('zegt dat een bedrag nog niet of niet meer geldt, en noemt niets van een gemeente zonder eigen beleid', async () => {
    const letOp = async (dag: string) => (await ronde([], dag, true)).regels.filter((r) => r.startsWith('let op'));
    expect((await letOp('2026-12-26'))[0]).toBe('let op: norm alleenstaande geldt pas vanaf 2027-01-01');
    expect(await letOp('2027-08-01')).toHaveLength(3);
    expect((await letOp('2027-08-01'))[0]).toContain('heeft geen bedrag dat nu geldt');
  });

  it('een bedrag van later laat een eerder bedrag staan', async () => {
    const vorige = rij('norm alleenstaande', 140_000, {
      id: 'vorige',
      geldtVan: kalenderdatum('2026-07-01'),
      geldtTotEnMet: kalenderdatum('2026-12-31'),
    });
    const { opslag, regels } = await ronde([vorige], '2027-02-01', true);
    expect(opslag.geschreven).toHaveLength(3);
    expect(regels.join('\n')).not.toContain('vervangt');
  });
});
