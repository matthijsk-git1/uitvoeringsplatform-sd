import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  type AangebodenAantal,
  type Aanbodstand,
  type Aanbodwijziging,
  gevolgenVan,
  type Productvan,
  toetsWijziging,
  type VastgelegdProduct,
} from './aanbod-wijzigen.js';

// R-075: wat er aan het aanbod kan veranderen, en wat een wijziging met aangeboden besluiten doet (GC-264). Synthetisch.
const dag = kalenderdatum;
const VANDAAG = dag('2027-02-15');
const HULP: Productvan = { domein: 'wmo', voorziening: 'hulp' };
const LEEG: Productvan = { domein: 'wmo', voorziening: 'leeg' };
const JEUGD_A: Productvan = { domein: 'jeugd', aanbieder: 'aanbieder-a' };
const A1 = { aanbieder: 'aanbieder-a', categorie: '01', code: 'A1' };

const rij = (volgnummer: number, anders: Partial<VastgelegdProduct> = {}): VastgelegdProduct => ({
  van: HULP,
  volgnummer,
  ...A1,
  geldtVan: null,
  laatsteDag: null,
  ingetrokken: false,
  ...anders,
});

const stand = (anders: Partial<Aanbodstand> = {}): Aanbodstand => ({
  aanbieders: [
    { id: 'aanbieder-a', naam: 'Aanbieder A (synthetisch)', agbCode: '00000001', laatsteDag: null },
    { id: 'aanbieder-b', naam: 'Aanbieder B (synthetisch)', agbCode: '00000002', laatsteDag: dag('2027-03-31') },
  ],
  voorzieningen: [
    { id: 'hulp', naam: 'Hulp thuis', aanvragen: 7, zonderBesluit: 3 },
    { id: 'leeg', naam: 'Vervoer', aanvragen: 0, zonderBesluit: 0 },
  ],
  producten: [rij(1), rij(2, { van: JEUGD_A, categorie: '45', code: 'JA' })],
  jeugd: true,
  ...anders,
});

const toets = (wijziging: Aanbodwijziging, bij = stand()) =>
  toetsWijziging(bij, wijziging, { vandaag: VANDAAG, nieuwId: 'nieuw' });
const reden = (wijziging: Aanbodwijziging, bij = stand()) => {
  const uitkomst = toets(wijziging, bij);
  return 'weigering' in uitkomst ? uitkomst.weigering : null;
};
const vastleggingen = (wijziging: Aanbodwijziging, bij = stand()) => {
  const uitkomst = toets(wijziging, bij);
  if ('weigering' in uitkomst) throw new Error(`geweigerd: ${uitkomst.weigering}`);
  return uitkomst.vastleggingen;
};
const product = (anders: object = {}): Aanbodwijziging => ({
  soort: 'product wijzigen',
  voorziening: 'hulp',
  ...A1,
  code: 'A2',
  ingangsdag: VANDAAG,
  ...anders,
});
const aanbieder = (naam: string, agbCode: string): Aanbodwijziging => ({ soort: 'aanbieder toevoegen', naam, agbCode });
const laatsteDag = (van: Productvan, op: string | null): Aanbodwijziging => ({
  soort: 'laatste dag product',
  van,
  laatsteDag: op === null ? null : dag(op),
});

describe('wat er kan veranderen (R-075)', () => {
  it.each([
    [aanbieder(' ', '00000009'), 'naam ongeldig'],
    [aanbieder('X', '0000009'), 'agb-code ongeldig'],
    [aanbieder('X', '0000000a'), 'agb-code ongeldig'],
    [aanbieder('X', '00000002'), 'agb-code bestaat al'],
    [aanbieder('X', ' 00000009 '), null],
  ] as const)('een aanbieder toevoegen %#', (wijziging, verwacht) => {
    expect(reden(wijziging)).toBe(verwacht);
  });

  it.each([
    ['aanbieder-a', 'Aanbieder A (synthetisch) ', 'niets veranderd'],
    ['aanbieder-a', '', 'naam ongeldig'],
    ['aanbieder-x', 'X', 'niet gevonden'],
    ['aanbieder-a', 'Aanbieder A Zorg (synthetisch)', null],
  ] as const)('aanbieder %s heet voortaan %s', (wie, naam, verwacht) => {
    expect(reden({ soort: 'aanbieder hernoemen', aanbieder: wie, naam })).toBe(verwacht);
  });

  it.each([
    ['aanbieder-a', null, 'niets veranderd'],
    ['aanbieder-a', '2027-02-14', 'dag in het verleden'],
    ['aanbieder-x', '2027-03-01', 'niet gevonden'],
    ['aanbieder-a', '2027-02-15', null],
    ['aanbieder-b', '2027-03-31', 'niets veranderd'],
    ['aanbieder-b', null, null],
  ] as const)('de laatste dag van %s wordt %s', (wie, op, verwacht) => {
    const wijziging = { soort: 'laatste dag aanbieder', aanbieder: wie, laatsteDag: op && dag(op) } as const;
    expect(reden(wijziging)).toBe(verwacht);
  });

  it.each([
    [{}, null],
    [{ code: 'A1' }, 'niets veranderd'],
    [{ code: ' A2 ' }, null],
    [{ code: 'TELANG' }, 'productcode ongeldig'],
    [{ code: 'A-2' }, 'productcode ongeldig'],
    [{ categorie: '45' }, 'productcategorie ongeldig'],
    [{ categorie: '1' }, 'productcategorie ongeldig'],
    [{ ingangsdag: dag('2027-02-14') }, 'dag in het verleden'],
    [{ voorziening: 'onbekend' }, 'niet gevonden'],
    [{ aanbieder: 'aanbieder-x' }, 'niet gevonden'],
    // Aanbieder B stopt op 31 maart: op die dag kan het nog.
    [{ aanbieder: 'aanbieder-b', ingangsdag: dag('2027-03-31') }, null],
    [{ aanbieder: 'aanbieder-b', ingangsdag: dag('2027-04-01') }, 'aanbieder gestopt'],
  ])('een product wijzigen: %j', (anders, verwacht) => {
    expect(reden(product(anders))).toBe(verwacht);
  });

  it('hetzelfde product na een laatste dag weer laten leveren, kan', () => {
    const gestopt = stand({ producten: [rij(1, { laatsteDag: dag('2027-01-31') })] });
    expect(reden(product({ code: 'A1' }), gestopt)).toBeNull();
  });

  it('Jeugd: alleen als de gemeente Jeugd gebruikt, en alleen een code om te kiezen', () => {
    const wijziging = (code: string): Aanbodwijziging => ({
      soort: 'jeugdproduct wijzigen',
      aanbieder: 'aanbieder-b',
      code,
      ingangsdag: VANDAAG,
    });
    expect(reden(wijziging('JB'), stand({ jeugd: false }))).toBe('domein staat uit');
    expect(reden(wijziging(''))).toBe('productcode ongeldig');
    expect(vastleggingen(wijziging('JB'))).toEqual([
      {
        wat: 'product',
        product: {
          van: { domein: 'jeugd', aanbieder: 'aanbieder-b' },
          aanbieder: 'aanbieder-b',
          categorie: '45',
          code: 'JB',
          geldtVan: VANDAAG,
          laatsteDag: null,
          ingetrokken: false,
        },
      },
    ]);
  });

  it('een voorziening toevoegen: de naam komt één keer voor, hoofdletters tellen niet', () => {
    const nieuw = (naam: string, anders: object = {}): Aanbodwijziging => ({
      soort: 'voorziening toevoegen',
      naam,
      ...A1,
      ingangsdag: dag('2027-04-01'),
      ...anders,
    });
    expect(reden(nieuw('hulp THUIS'))).toBe('naam bestaat al');
    expect(reden(nieuw(''))).toBe('naam ongeldig');
    expect(reden(nieuw('Dagbesteding', { code: '' }))).toBe('productcode ongeldig');
    expect(reden(nieuw('Dagbesteding', { ingangsdag: dag('2027-02-14') }))).toBe('dag in het verleden');
    expect(vastleggingen(nieuw(' Dagbesteding '))).toMatchObject([
      { wat: 'nieuwe voorziening', id: 'voorziening-nieuw', naam: 'Dagbesteding' },
      { wat: 'product', product: { van: { voorziening: 'voorziening-nieuw' }, geldtVan: '2027-04-01' } },
    ]);
  });

  it.each([
    ['hulp', 'Anders', 'voorziening al aangevraagd'],
    ['leeg', 'Hulp thuis', 'naam bestaat al'],
    ['leeg', 'Vervoer', 'niets veranderd'],
    ['leeg', 'vervoer', null],
    ['leeg', ' ', 'naam ongeldig'],
    ['onbekend', 'Anders', 'niet gevonden'],
  ] as const)('voorziening %s heet voortaan %s', (voorziening, naam, verwacht) => {
    expect(reden({ soort: 'voorziening hernoemen', voorziening, naam })).toBe(verwacht);
  });

  it('een laatste dag: bij wat vandaag geldt, vóór een geplande wijziging, en weg te halen', () => {
    const gepland = stand({ producten: [rij(1), rij(2, { geldtVan: dag('2027-04-01'), code: 'A2' })] });
    expect(reden(laatsteDag(HULP, '2027-04-01'), gepland)).toBe('wijziging eerder gepland');
    expect(reden(laatsteDag(HULP, '2027-03-31'), gepland)).toBeNull();
    expect(reden(laatsteDag(HULP, null))).toBe('niets veranderd');
    expect(reden(laatsteDag(HULP, '2027-02-14'))).toBe('dag in het verleden');
    expect(reden(laatsteDag(LEEG, '2027-03-31'))).toBe('geen product');
    expect(reden(laatsteDag({ domein: 'jeugd', aanbieder: 'aanbieder-x' }, '2027-03-31'))).toBe('niet gevonden');
    const gestopt = stand({ producten: [rij(1, { laatsteDag: dag('2027-01-31') })] });
    expect(vastleggingen(laatsteDag(HULP, null), gestopt)).toMatchObject([
      { product: { ...A1, geldtVan: VANDAAG, laatsteDag: null, ingetrokken: false } },
    ]);
  });

  it('intrekken: alleen wat nog moet ingaan', () => {
    const intrekken = (op: string, van: Productvan = HULP): Aanbodwijziging => ({
      soort: 'geplande wijziging intrekken',
      van,
      ingangsdag: dag(op),
    });
    const gepland = stand({
      producten: [
        rij(1),
        rij(2, { geldtVan: VANDAAG, code: 'A2' }),
        rij(3, { geldtVan: dag('2027-03-01'), code: 'A3' }),
      ],
    });
    expect(reden(intrekken('2027-02-15'), gepland)).toBe('geen geplande wijziging');
    expect(reden(intrekken('2027-03-02'), gepland)).toBe('geen geplande wijziging');
    expect(reden(intrekken('2027-03-01', { domein: 'wmo', voorziening: 'onbekend' }))).toBe('niet gevonden');
    expect(vastleggingen(intrekken('2027-03-01'), gepland)).toMatchObject([
      { product: { code: 'A3', geldtVan: '2027-03-01', ingetrokken: true } },
    ]);
  });
});

describe('wat een wijziging met lopend werk doet (R-075, GC-264)', () => {
  const wacht = (ingangsdatum: string, aantal: number, anders: Partial<AangebodenAantal> = {}): AangebodenAantal => ({
    van: HULP,
    aanbod: A1,
    ingangsdatum: dag(ingangsdatum),
    aantal,
    ...anders,
  });
  const AANGEBODEN = [
    wacht('2027-02-22', 1),
    wacht('2027-03-15', 2),
    // Van vóór migratie 0118: daarvan is niet bekend welk product er gold.
    wacht('2027-03-15', 4, { aanbod: null }),
    // Al vervallen: het product was toen anders.
    wacht('2027-03-15', 8, { aanbod: { ...A1, code: 'OUD' } }),
    wacht('2027-03-15', 16, { van: JEUGD_A, aanbod: { ...A1, categorie: '45', code: 'JA' } }),
  ];
  const gevolgen = (wijziging: Aanbodwijziging, bij = stand()) =>
    gevolgenVan(bij, vastleggingen(wijziging, bij), AANGEBODEN, VANDAAG);

  it('alleen hulp die op of na de ingangsdag ingaat', () => {
    expect(gevolgen(product())).toEqual({ vervallen: 3, zonderBesluit: 3 });
    expect(gevolgen(product({ ingangsdag: dag('2027-03-01') }))).toEqual({ vervallen: 2, zonderBesluit: 3 });
    expect(gevolgen(product({ ingangsdag: dag('2027-03-16') }))).toEqual({ vervallen: 0, zonderBesluit: 3 });
  });

  it('een laatste dag raakt ook een besluit waarvan niet bekend is welk product er gold', () => {
    expect(gevolgen(laatsteDag(HULP, '2027-03-01'))).toEqual({ vervallen: 6, zonderBesluit: 3 });
    expect(gevolgen(laatsteDag(HULP, '2027-03-15'))).toEqual({ vervallen: 0, zonderBesluit: 3 });
  });

  it('stopt een aanbieder, dan telt alles mee wat hij levert, bij de Wmo en bij Jeugd', () => {
    const stopt = { soort: 'laatste dag aanbieder', aanbieder: 'aanbieder-a', laatsteDag: dag('2027-03-01') } as const;
    expect(gevolgen(stopt)).toEqual({ vervallen: 22, zonderBesluit: 3 });
    // Vanaf vandaag levert B de hulp thuis: de aanvragen daarvoor zijn niet meer van A.
    const over = stand({ producten: [rij(1), rij(2, { aanbieder: 'aanbieder-b', geldtVan: VANDAAG })] });
    expect(gevolgen(stopt, over).zonderBesluit).toBe(0);
  });

  it('bij Jeugd en bij een naam zegt het niets over aanvragen voor de Wmo', () => {
    const jeugd = {
      soort: 'jeugdproduct wijzigen',
      aanbieder: 'aanbieder-a',
      code: 'JX',
      ingangsdag: VANDAAG,
    } as const;
    expect(gevolgen(jeugd)).toEqual({ vervallen: 16, zonderBesluit: null });
    expect(gevolgen({ soort: 'aanbieder hernoemen', aanbieder: 'aanbieder-a', naam: 'Anders' })).toEqual({
      vervallen: 0,
      zonderBesluit: null,
    });
  });

  it('intrekken laat vervallen wat al op het geplande product was aangeboden', () => {
    const gepland = stand({ producten: [rij(1), rij(2, { geldtVan: dag('2027-03-01'), code: 'OUD' })] });
    const wijziging = { soort: 'geplande wijziging intrekken', van: HULP, ingangsdag: dag('2027-03-01') } as const;
    expect(gevolgen(wijziging, gepland)).toEqual({ vervallen: 8, zonderBesluit: 3 });
  });

  it('zonder product over: wat was aangeboden, vervalt', () => {
    const alleenGepland = stand({ producten: [rij(1, { geldtVan: dag('2027-03-01') })] });
    const wijziging = { soort: 'geplande wijziging intrekken', van: HULP, ingangsdag: dag('2027-03-01') } as const;
    expect(gevolgen(wijziging, alleenGepland)).toEqual({ vervallen: 2, zonderBesluit: 3 });
  });
});
