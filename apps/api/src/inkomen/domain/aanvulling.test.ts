import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  type Aanvulling,
  aanvulfout,
  beslissingOver,
  nietBehandelenOp,
  type OntvangenStuk,
  standVanDeAanvulling,
} from './aanvulling.js';
import type { Aanvulstuk, Inkomensdocumentsoort } from './document.js';

// R-061 en R-063 (docs/context/inkomen/regels.md). De datums van V-I25: aangevraagd op 25 januari, gevraagd op 27 januari.
const dag = kalenderdatum;
const AANGEVRAAGD = dag('2027-01-25');
const RAAD = 'besluit van de Raad';
const INKOMEN = 'bewijs van inkomen';

const stuk = (soort: Inkomensdocumentsoort, ontvangenOp: string, vastgelegdOp?: string): OntvangenStuk => ({
  soort,
  ontvangenOp: dag(ontvangenOp),
  vastgelegdOp: vastgelegdOp ?? `${ontvangenOp}T10:00:00.000Z`,
});
const gevraagd = (
  stukken: readonly Aanvulstuk[],
  ontvangen: readonly OntvangenStuk[] = [],
  op = '2027-01-27',
  uiterlijk = '2027-02-10',
): Aanvulling => ({
  verzoek: { stukken, gevraagdOp: dag(op), tijdstip: `${op}T09:00:00.000Z`, uiterlijk: dag(uiterlijk) },
  ontvangen,
});
const beslissing = (aanvulling: Aanvulling | undefined, vandaag: string, aangevraagd = AANGEVRAAGD) =>
  beslissingOver(aangevraagd, aanvulling, dag(vandaag));

describe('de beslistermijn staat stil zolang de gemeente op stukken wacht (R-061; B-007 art. 4:15; B-105)', () => {
  it('V-I25: gevraagd op 27 januari, ontvangen op 4 februari: acht dagen later, dus 30 maart', () => {
    expect(beslissing(undefined, '2027-01-26')).toMatchObject({ einddatum: '2027-03-22', staatStil: false });
    expect(beslissing(gevraagd([RAAD]), '2027-01-28')).toMatchObject({
      staatStil: true,
      uitleg: expect.stringContaining('stil vanaf 28 januari 2027'),
    });
    const daarna = beslissing(gevraagd([RAAD], [stuk(RAAD, '2027-02-04')]), '2027-02-20');
    expect(daarna).toMatchObject({ einddatum: '2027-03-30', staatStil: false });
    expect(daarna.uitleg).toBe(
      'De gemeente beslist uiterlijk op 30 maart 2027: acht weken en 8 dagen na de aanvraag van 25 januari 2027. De 8 dagen ' +
        'tellen erbij, omdat de gemeente zo lang op stukken wachtte (Algemene wet bestuursrecht, art. 4:13 en 4:15).',
    );
  });

  it('B-105: aangevraagd op 22 november 2019, gevraagd op de 25e, compleet op 17 december: 22 dagen erbij', () => {
    const uitDeZaak = gevraagd([RAAD], [stuk(RAAD, '2019-12-17')], '2019-11-25', '2019-12-31');
    expect(standVanDeAanvulling(uitDeZaak, dag('2020-01-01'))).toMatchObject({ einde: '2019-12-17', dagen: 22 });
  });

  it('staat ze nog stil, dan is het einde wat het zou zijn als alles vandaag binnenkwam', () => {
    const wacht = gevraagd([RAAD]);
    expect(['2027-01-27', '2027-01-28', '2027-02-04'].map((d) => beslissing(wacht, d).einddatum)).toEqual([
      '2027-03-22',
      '2027-03-23',
      '2027-03-30',
    ]);
  });

  it('komt er niets, dan loopt ze verder na de laatste dag om aan te vullen', () => {
    const wacht = gevraagd([RAAD]);
    expect(beslissing(wacht, '2027-02-10').staatStil).toBe(true);
    expect(beslissing(wacht, '2027-02-11')).toMatchObject({ staatStil: false, einddatum: '2027-04-05' });
    expect(beslissing(wacht, '2027-03-11').einddatum).toBe('2027-04-05');
    expect(standVanDeAanvulling(wacht, dag('2027-02-11'))).toMatchObject({ stand: 'termijn verstreken', dagen: 14 });
  });

  it('wat na die dag binnenkomt, verlengt de termijn niet verder', () => {
    const laat = gevraagd([RAAD], [stuk(RAAD, '2027-02-20')]);
    expect(standVanDeAanvulling(laat, dag('2027-02-21'))).toMatchObject({
      stand: 'compleet',
      einde: '2027-02-10',
      dagen: 14,
    });
  });

  it('valt het nieuwe einde in het weekend, dan schuift het door (B-006 art. 1)', () => {
    const { einddatum, uitleg } = beslissing(gevraagd([RAAD], [stuk(RAAD, '2027-02-01')]), '2027-02-20');
    expect(einddatum).toBe('2027-03-30');
    expect(uitleg).toContain('valt op een zaterdag, daarom schuift het einde naar de eerstvolgende werkdag');
  });

  it('gevraagd op of na de laatste dag van de termijn verlengt niets: er loopt dan geen termijn meer', () => {
    const teLaat = gevraagd([RAAD], [], '2027-03-22', '2027-04-05');
    expect(beslissing(teLaat, '2027-03-25')).toMatchObject({ einddatum: '2027-03-22', staatStil: false });
  });
});

describe('wanneer de aanvraag compleet is', () => {
  it('pas als elk gevraagd stuk er is; de dag van het laatste telt', () => {
    const half = gevraagd([RAAD, INKOMEN], [stuk(INKOMEN, '2027-01-29')]);
    expect(standVanDeAanvulling(half, dag('2027-02-01'))).toEqual({
      stand: 'wacht',
      stukken: [
        { soort: RAAD, ontvangenOp: null },
        { soort: INKOMEN, ontvangenOp: '2027-01-29' },
      ],
      einde: null,
      dagen: 5,
    });
    const heel = gevraagd([RAAD, INKOMEN], [stuk(INKOMEN, '2027-01-29'), stuk(RAAD, '2027-02-04')]);
    expect(standVanDeAanvulling(heel, dag('2027-02-05'))).toMatchObject({
      stand: 'compleet',
      einde: '2027-02-04',
      dagen: 8,
    });
  });

  it('wat er al was vóór de vraag telt niet, want dat was niet genoeg; van twee telt de eerste', () => {
    const eerder = stuk(RAAD, '2027-01-27', '2027-01-27T08:59:00.000Z');
    expect(standVanDeAanvulling(gevraagd([RAAD], [eerder]), dag('2027-01-30')).stand).toBe('wacht');
    const twee = [eerder, stuk(RAAD, '2027-02-04'), stuk(RAAD, '2027-02-02')];
    expect(standVanDeAanvulling(gevraagd([RAAD], twee), dag('2027-02-05')).einde).toBe('2027-02-02');
  });

  it('was een stuk eerder bekend dan de vraag, dan staat de termijn niet stil', () => {
    const later = stuk(RAAD, '2027-01-20', '2027-02-04T10:00:00.000Z');
    expect(standVanDeAanvulling(gevraagd([RAAD], [later]), dag('2027-02-05'))).toMatchObject({
      einde: '2027-01-27',
      dagen: 0,
    });
  });

  it('wat op een latere dag binnenkwam dan vandaag, is er nog niet', () => {
    const morgen = gevraagd([RAAD], [stuk(RAAD, '2027-02-04')]);
    expect(standVanDeAanvulling(morgen, dag('2027-02-03')).stand).toBe('wacht');
  });
});

describe('om aanvulling vragen (R-063)', () => {
  const vandaag = dag('2027-01-27');
  it.each([
    [[RAAD], '2027-01-28', null],
    [[RAAD, INKOMEN, 'nota van de advocaat'], '2027-03-24', null],
    [[], '2027-02-10', 'geen stuk gekozen'],
    [[RAAD, RAAD], '2027-02-10', 'stuk dubbel'],
    [[RAAD], '2027-01-27', 'uiterste dag niet na vandaag'],
    [[RAAD], '2027-03-25', 'uiterste dag te ver weg'],
  ] as const)('%j uiterlijk op %s: %s', (stukken, uiterlijk, fout) => {
    expect(aanvulfout({ stukken, uiterlijk: dag(uiterlijk) }, vandaag)).toBe(fout);
  });
});

describe('V-I28: wanneer de gemeente kan besluiten niet te behandelen (B-007 art. 4:5)', () => {
  const NOTA = 'nota van de advocaat';
  const kan = (aanvulling: Aanvulling | undefined, op: string) => nietBehandelenOp(aanvulling, dag(op));

  it('na de laatste dag om aan te vullen, en vier weken lang', () => {
    const wacht = gevraagd([RAAD, INKOMEN]);
    expect(kan(wacht, '2027-02-11')).toEqual({
      stukken: [INKOMEN],
      gevraagdOp: '2027-01-27',
      uiterlijk: '2027-02-10',
      bekendTotEnMet: '2027-03-10',
    });
    expect(kan(wacht, '2027-03-10')).not.toBeNull();
    expect([kan(wacht, '2027-02-10'), kan(wacht, '2027-03-11'), kan(undefined, '2027-02-11')]).toEqual([
      null,
      null,
      null,
    ]);
  });

  it('V-I25: nooit omdat het besluit van de Raad er niet is', () => {
    expect(kan(gevraagd([RAAD]), '2027-02-11')).toBeNull();
    expect(kan(gevraagd([RAAD, INKOMEN], [stuk(INKOMEN, '2027-02-04')]), '2027-02-11')).toBeNull();
  });

  it('een stuk dat er is telt mee, ook als het te laat kwam', () => {
    const deels = gevraagd([INKOMEN, NOTA], [stuk(INKOMEN, '2027-02-20')]);
    expect(kan(deels, '2027-02-19')?.stukken).toEqual([INKOMEN, NOTA]);
    expect(kan(deels, '2027-02-20')?.stukken).toEqual([NOTA]);
    expect(kan(gevraagd([INKOMEN], [stuk(INKOMEN, '2027-02-20')]), '2027-02-22')).toBeNull();
  });
});
