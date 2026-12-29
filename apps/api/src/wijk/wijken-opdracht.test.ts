import { beforeEach, describe, expect, it } from 'vitest';
import { parseGemeente } from '../gemeente/gemeente.js';
import { kalenderdatum } from '../kalender/domain/kalenderdatum.js';
import { WijktabelInlezen, type Wijktabelopslag } from './application/wijktabel-inlezen.js';
import type { Adresregel, StaandeWijktabel, Wijktabel } from './domain/wijktabel.js';
import { leesWijkenopdracht, wijkenregels } from './wijken-opdracht.js';

// R-081: het commando `wijken`. De database erbij staat in `scripts/ci/test-inrichten.sh` en `wmo-melding/wijk-opzoeken.integratie.test.ts`. Verzonnen wijken.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);

const adres = (huisnummer: number, wijkcode: string): Adresregel => ({
  postcode: '2511CA',
  huisnummer,
  wijkcode,
  buurtcode: `${wijkcode}01`,
});
const NOORD = { code: '051801', naam: 'Noord' };
const OOST = { code: '051802', naam: 'Oost' };
const tabel = (dag: string, deel: Partial<Wijktabel> = {}): Wijktabel => ({
  peildatum: kalenderdatum(dag),
  adressen: [adres(21, '051801'), adres(49, '051802')],
  wijken: [NOORD, OOST],
  ...deel,
});

class Geheugen implements Wijktabelopslag {
  staand: StaandeWijktabel = { peildatum: null, adressen: [], wijken: [] };
  readonly alleenLezen: boolean[] = [];
  vervangen = 0;
  transactie: Wijktabelopslag['transactie'] = (_gemeente, alleenLezen, werk) => {
    this.alleenLezen.push(alleenLezen);
    return werk({
      staand: async () => this.staand,
      vervang: async ({ peildatum, adressen, wijken }) => {
        this.vervangen += 1;
        const weg = this.staand.wijken.filter((w) => !wijken.some((n) => n.code === w.code));
        this.staand = {
          peildatum,
          adressen,
          wijken: [...wijken.map((w) => ({ ...w, vervallen: false })), ...weg.map((w) => ({ ...w, vervallen: true }))],
        };
      },
    });
  };
}
let opslag: Geheugen;
const lees = async (t: Wijktabel, voerUit = true) =>
  wijkenregels(await new WijktabelInlezen(opslag).ronde(vlietdorp, t, voerUit));

beforeEach(() => {
  opslag = new Geheugen();
});

describe('de opdracht', () => {
  it('gemeente, twee bestanden en een peildatum; alleen met --voer-uit verandert er iets', () => {
    const goed = { gemeente: 'vlietdorp', adressen: 'a.csv', wijken: 'w.csv', peildatum: '2026-08-01' };
    expect(leesWijkenopdracht(['vlietdorp', 'a.csv', 'w.csv', '2026-08-01'])).toEqual({ ...goed, voerUit: false });
    expect(leesWijkenopdracht(['vlietdorp', 'a.csv', 'w.csv', '2026-08-01', '--voer-uit'])).toEqual({
      ...goed,
      voerUit: true,
    });
  });

  it.each([
    [[]],
    [['vlietdorp', 'a.csv', 'w.csv']],
    [['vlietdorp', 'a.csv', 'w.csv', '01-08-2026']],
    [['vlietdorp', 'a.csv', 'w.csv', '2026-02-30']],
    [['vlietdorp', 'a.csv', 'w.csv', '2026-08-01', 'nog-iets']],
    [['vlietdorp', 'a.csv', 'w.csv', '2026-08-01', '--voeruit']],
    [['vlietdorp', 'a.csv', 'w.csv', '2026-08-01', '--voer-uit', '--voer-uit']],
  ])('%j is geen opdracht', (argumenten) => {
    expect(leesWijkenopdracht(argumenten)).toBeUndefined();
  });
});

describe('de tabel inlezen', () => {
  it('een proef schrijft niets, en vraagt een transactie die alleen leest', async () => {
    expect(await lees(tabel('2026-08-01'), false)).toEqual([
      'proef: er verandert niets; met --voer-uit wel',
      'er stond nog geen tabel',
      'nieuwe wijk 051801: Noord',
      'nieuwe wijk 051802: Oost',
      'klaar: zou inlezen 2 adressen in 2 wijken, peildatum 2026-08-01; erbij 2, weg 0, andere wijk of buurt 0',
    ]);
    expect([opslag.alleenLezen, opslag.vervangen]).toEqual([[true], 0]);
  });

  it('GC-286: een nieuwe tabel vervangt de vorige als geheel; een wijk die er niet meer in staat, vervalt', async () => {
    await lees(tabel('2026-08-01'));
    const regels = await lees(
      tabel('2027-08-01', {
        adressen: [adres(21, '051801'), adres(49, '051803'), adres(51, '051803')],
        wijken: [
          { code: '051801', naam: 'Noord en Haven' },
          { code: '051803', naam: 'Zuid' },
        ],
      }),
    );

    expect(regels).toEqual([
      'er stond een tabel van 2026-08-01',
      'nieuwe wijk 051803: Zuid',
      'andere naam voor wijk 051801: Noord en Haven, was Noord',
      'let op: wijk 051802 (Oost) staat er niet meer in en vervalt',
      'klaar: ingelezen 3 adressen in 2 wijken, peildatum 2027-08-01; erbij 1, weg 0, andere wijk of buurt 1',
    ]);
    expect(opslag.staand.peildatum).toBe('2027-08-01');
    expect(opslag.staand.wijken).toContainEqual({ code: '051802', naam: 'Oost', vervallen: true });

    // Een oudere tabel komt er niet meer overheen.
    expect(await lees(tabel('2026-08-01'))).toEqual([
      'fout: de tabel van 2027-08-01 staat er al, en die is nieuwer; er is niets veranderd',
    ]);
    expect(opslag.vervangen).toBe(2);
  });

  it('dezelfde tabel nog een keer verandert niets; dezelfde inhoud met een nieuwe peildatum wel', async () => {
    await lees(tabel('2026-08-01'));
    expect((await lees(tabel('2026-08-01'))).at(-1)).toMatch(/^klaar: stond er al 2 adressen/);
    expect(opslag.vervangen).toBe(1);
    await lees(tabel('2027-08-01'));
    expect(opslag.vervangen).toBe(2);
  });

  it('een vervallen wijk die terugkomt, is weer nieuw en vervalt daarna gewoon opnieuw', async () => {
    const zonderOost = { adressen: [adres(21, '051801')], wijken: [NOORD] };
    await lees(tabel('2026-08-01'));
    await lees(tabel('2027-08-01', zonderOost));
    expect(await lees(tabel('2028-08-01', zonderOost))).not.toContainEqual(expect.stringContaining('vervalt'));
    expect(await lees(tabel('2029-08-01'))).toContain('nieuwe wijk 051802: Oost');
  });

  it('waarschuwt als er veel adressen ontbreken: het bestand is dan misschien niet compleet', async () => {
    const straat = Array.from({ length: 20 }, (_, i) => adres(i + 1, '051801'));
    await lees(tabel('2026-08-01', { adressen: straat, wijken: [NOORD] }));
    const nu = (aantal: number) =>
      lees(tabel('2027-08-01', { adressen: straat.slice(0, aantal), wijken: [NOORD] }), false);
    expect((await nu(18)).filter((r) => r.startsWith('let op'))).toEqual([]);
    expect((await nu(17)).filter((r) => r.startsWith('let op'))).toEqual([
      'let op: 3 van de 20 adressen staan er niet meer in; klopt het bestand?',
    ]);
  });
});
