import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { TESTBSN_A, TESTBSN_B } from '../../testhulp/bsn.testhulp.js';
import {
  type Aanbiedertoewijzing,
  type BerichtMetVerloop,
  type Betrokkenen,
  isNieuweReden,
  maakAanbiedertoewijzing,
  magOpnieuwVersturen,
  magZelfAfronden,
  openToewijzingstaak,
  REDENEN_DIE_VANZELF_VERDWIJNEN,
  type PersoonVoorBericht,
  redenZonderBericht,
  standVanToewijzing,
  stelToewijzingsberichtOp,
  TOEWIJZINGSREDENEN,
  woontBij,
  type Toewijzingsreden,
  type Toewijzingstaak,
} from './aanbiedertoewijzing.js';
import { LEGE_BESLUITINHOUD, leesTelefoonnummer, toetsBesluitinvoer } from './besluit.js';

// R-044 en R-045 De toewijzing aan de aanbieder (docs/context/jeugd/regels.md), met de concept-cases V-J16 tot en met V-J19. Verzonnen
// personen met test-BSN's.
const INHOUD = {
  ...LEGE_BESLUITINHOUD,
  aanbieder: 'aanbieder-a',
  motivering: 'MERKWOORD',
  ingangsdatum: kalenderdatum('2027-04-01'),
  einddatum: kalenderdatum('2027-09-30'),
  omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
} as const;
const PRODUCT = { aanbieder: 'aanbieder-a', agbCode: '00000001', categorie: '45', code: 'VJ45' };
const BIJ = { id: 'JT-1', aanvraag: 'JA-1', toewijzingsnummer: 1, toegewezenOp: '2027-03-15T10:00:00.000Z' };
const toewijzing = (): Aanbiedertoewijzing => {
  const gemaakt = maakAanbiedertoewijzing(BIJ, PRODUCT, INHOUD);
  if (gemaakt === undefined) throw new Error('verwachtte een toewijzing');
  return gemaakt;
};
const ADRES = { straat: 'Dorpsstraat', huisnummer: 12, huisletter: undefined, postcode: '2515LR', plaats: 'Vlietdorp' };
const KAI: PersoonVoorBericht = {
  ...ADRES,
  voornamen: 'Kai',
  geslachtsnaam: 'Jansen',
  geslacht: 'man',
  geboortedatum: '2016-05-01',
};
const OLGA: PersoonVoorBericht = { ...KAI, voornamen: 'Olga', geslacht: 'vrouw', geboortedatum: '1990-01-01' };
const BERICHT = { afzender: '0518', ontvanger: '00000001', identificatie: '41', dagtekening: '2027-03-15' };
const stelOp = (anders: {
  kind?: PersoonVoorBericht | undefined;
  ouder?: PersoonVoorBericht | undefined;
  bsnOuder?: string | null;
  telefoonOuder?: string;
}) => {
  const betrokkenen: Betrokkenen = {
    kind: { bsn: TESTBSN_B, gegevens: 'kind' in anders ? anders.kind : KAI },
    ouder: {
      bsn: anders.bsnOuder === undefined ? TESTBSN_A : anders.bsnOuder,
      gegevens: 'ouder' in anders ? anders.ouder : OLGA,
    },
    telefoonOuder: anders.telefoonOuder ?? null,
  };
  return stelToewijzingsberichtOp(toewijzing(), BERICHT, betrokkenen);
};

describe('het bericht (V-J16)', () => {
  it('noemt het kind als cliënt en de aanvrager als ouder op het gedeelde adres, en verder niets', () => {
    expect(stelOp({})).toEqual({
      bericht: {
        ...BERICHT,
        client: {
          bsn: TESTBSN_B,
          geboortedatum: '2016-05-01',
          geslacht: 'man',
          naam: { voornamen: 'Kai', geslachtsnaam: 'Jansen' },
          adres: ADRES,
        },
        relaties: [
          {
            nummer: '1',
            soort: 'ouder',
            naam: { voornamen: 'Olga', geslachtsnaam: 'Jansen' },
            contact: { adres: ADRES },
          },
        ],
        product: {
          toewijzingsnummer: 1,
          categorie: '45',
          code: 'VJ45',
          toewijzingsdatum: '2027-03-15',
          toewijzingstijd: '11:00:00',
          ingangsdatum: '2027-04-01',
          einddatum: '2027-09-30',
          omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
        },
      },
    });
    const tekst = JSON.stringify(stelOp({}));
    expect(tekst).not.toContain('MERKWOORD');
    // Het BSN van de ouder heeft de aanbieder niet nodig.
    expect(tekst).not.toContain(TESTBSN_A);
  });

  it.each([
    ['een ander huisnummer', { huisnummer: 14 }],
    ['een andere huisletter', { huisletter: 'B' }],
    ['geen adres', { straat: '' }],
  ])('de ouder met %s: geen bericht, tenzij de consulent een telefoonnummer koos', (_wat, anders) => {
    const ouder = { ...OLGA, ...anders };
    expect(stelOp({ ouder })).toEqual({ ontbreekt: ['contactgegeven van de ouder'] });
    const metNummer = stelOp({ ouder, telefoonOuder: '0612345678' });
    expect(metNummer).toMatchObject({
      bericht: { relaties: [{ contact: { telefoon: { landnummer: '0031', nummer: '0612345678' } } }] },
    });
    // Het adres van de ouder staat er dan nergens in.
    expect(JSON.stringify('bericht' in metNummer && metNummer.bericht.relaties)).not.toContain('Dorpsstraat');
  });

  it('noemt alles wat er mist in één keer', () => {
    expect(stelOp({ kind: undefined, ouder: undefined })).toEqual({
      ontbreekt: ['kind niet in de BRP', 'ouder niet in de BRP'],
    });
    expect(stelOp({ bsnOuder: null, ouder: undefined })).toEqual({ ontbreekt: ['ouder zonder BSN'] });
    expect(
      stelOp({ kind: { ...KAI, geslachtsnaam: ' ', postcode: '' }, ouder: { ...OLGA, geslachtsnaam: '' } }),
    ).toEqual({
      ontbreekt: ['naam van het kind', 'adres van het kind', 'naam van de ouder', 'contactgegeven van de ouder'],
    });
  });

  it('zonder voornamen staat er geen lege voornaam in', () => {
    const uitkomst = stelOp({ kind: { ...KAI, voornamen: '' } });
    expect('bericht' in uitkomst && uitkomst.bericht.client.naam.voornamen).toBeUndefined();
  });

  it('de reden van de taak: alleen een contactgegeven is iets anders dan een bericht dat niet klopt', () => {
    expect(redenZonderBericht(['contactgegeven van de ouder'])).toBe('contactgegeven beoordelen');
    expect(redenZonderBericht(['naam van de ouder', 'contactgegeven van de ouder'])).toBe('bericht niet geldig');
  });

  it('na een verwijzing (R-114): met de referentie, en zonder ouder als de aanbieder die al kent', () => {
    const met = maakAanbiedertoewijzing(
      { ...BIJ, referentieAanbieder: 'DB-77', gezagsdrager: 'p-olga' },
      PRODUCT,
      INHOUD,
    );
    if (met === undefined) throw new Error('verwachtte een toewijzing');
    expect(met).toMatchObject({ referentieAanbieder: 'DB-77', gezagsdrager: 'p-olga' });
    const kind = { bsn: TESTBSN_B, gegevens: KAI };
    const zonder = stelToewijzingsberichtOp(met, BERICHT, { kind, ouder: null, telefoonOuder: null });
    expect(zonder).toMatchObject({
      bericht: { relaties: [], gezagsdragerBekend: true, product: { referentieAanbieder: 'DB-77' } },
    });
    const ouder = { bsn: TESTBSN_A, gegevens: OLGA };
    const metOuder = stelToewijzingsberichtOp(met, BERICHT, { kind, ouder, telefoonOuder: null });
    expect('bericht' in metOuder && metOuder.bericht).not.toHaveProperty('gezagsdragerBekend');
    expect(stelOp({})).not.toHaveProperty('bericht.product.referentieAanbieder');
  });

  it('wie bij het kind woont: hetzelfde adres, en een leeg adres telt niet', () => {
    expect(woontBij(OLGA, KAI)).toBe(true);
    expect(woontBij({ ...OLGA, huisnummer: 99 }, KAI)).toBe(false);
    const geen = { postcode: '', straat: '', plaats: '' };
    expect(woontBij({ ...OLGA, ...geen }, { ...KAI, ...geen })).toBe(false);
  });

  it('een onvolledig besluit geeft geen toewijzing', () => {
    expect(maakAanbiedertoewijzing(BIJ, PRODUCT, LEGE_BESLUITINHOUD)).toBeUndefined();
    const zonderOmvang = { ...INHOUD, omvang: LEGE_BESLUITINHOUD.omvang };
    expect(maakAanbiedertoewijzing(BIJ, PRODUCT, zonderOmvang)).toBeUndefined();
  });
});

describe('de keuzes van de consulent over het bericht', () => {
  it.each([
    ['06 12 34 56 78', '0612345678'],
    ['+31 6-12345678', '0612345678'],
    ['0031 (0)612345678', undefined],
    ['(070) 123.45.67', '0701234567'],
    ['', null],
    [undefined, null],
    ['+32 470 12 34 56', undefined],
    ['112', undefined],
    ['0012345678', undefined],
    ['bel de buren', undefined],
  ])('telefoonnummer %j wordt %j', (invoer, verwacht) => {
    expect(leesTelefoonnummer(invoer)).toBe(verwacht);
  });

  it('"niet via het berichtenverkeer" vraagt een reden; zonder die keuze telt een reden niet', () => {
    const toets = (anders: object) => {
      const uitkomst = toetsBesluitinvoer({ omvang: {}, ...anders } as never, { aanbieders: [] } as never);
      return uitkomst.geldig ? uitkomst.inhoud.redenNietViaBerichtenverkeer : uitkomst.fout;
    };
    expect(toets({ nietViaBerichtenverkeer: true, redenNietViaBerichtenverkeer: ' ' })).toBe('reden ontbreekt');
    expect(toets({ nietViaBerichtenverkeer: true, redenNietViaBerichtenverkeer: 'x'.repeat(501) })).toBe(
      'reden te lang',
    );
    expect(toets({ nietViaBerichtenverkeer: true, redenNietViaBerichtenverkeer: ' Onveilig ' })).toBe('Onveilig');
    expect(toets({ redenNietViaBerichtenverkeer: 'Onveilig' })).toBeNull();
    expect(toets({ telefoonOuder: '112' })).toBe('geen Nederlands telefoonnummer');
  });
});

const bericht = (id: string, anders: Partial<BerichtMetVerloop> = {}): BerichtMetVerloop => ({
  id,
  aangenomen: false,
  laatstePogingOp: null,
  uitkomstOnbekendOp: null,
  ingetrokken: false,
  retour: null,
  ...anders,
});
const OP = '2027-03-15T10:00:00.000Z';
const LATER = '2027-03-15T10:05:00.000Z';
const weg = { aangenomen: true, laatstePogingOp: LATER };
const GOED = { uitkomst: 'goedgekeurd', codes: [], ontvangenOp: LATER } as const;
const FOUT = { uitkomst: 'afgekeurd', codes: ['0001'], ontvangenOp: LATER } as const;
const taak = (id: string, bij: string | null, reden: Toewijzingsreden): Toewijzingstaak => ({
  id,
  bericht: bij,
  reden,
  tijdstip: OP,
});

describe('de stand (R-045)', () => {
  it.each([
    ['geen bericht', [], []],
    ['klaargezet', [bericht('JU-1')], []],
    ['klaargezet', [bericht('JU-1', { laatstePogingOp: OP })], [taak('1', 'JU-1', 'niet verzonden')]],
    ['ingetrokken', [bericht('JU-1', { ingetrokken: true })], [taak('1', 'JU-1', 'gezagsdrager veranderd')]],
    ['verzonden', [bericht('JU-1', weg)], []],
    ['uitgebleven', [bericht('JU-1', weg)], [taak('1', 'JU-1', 'uitgebleven')]],
    ['geaccepteerd', [bericht('JU-1', { ...weg, retour: GOED })], [taak('1', 'JU-1', 'uitgebleven')]],
    ['afgekeurd', [bericht('JU-1', { ...weg, retour: FOUT })], []],
    // V-J19: het nieuwste bericht telt, ook als het oude daarna alsnog wordt afgekeurd.
    [
      'verzonden',
      [bericht('JU-1', { ...weg, retour: FOUT }), bericht('JU-2', weg)],
      [taak('1', 'JU-1', 'uitgebleven')],
    ],
  ] as const)('is "%s"', (stand, berichten, taken) => {
    expect(standVanToewijzing({ berichten, taken })).toBe(stand);
  });
});

describe('de open taak', () => {
  const open = (berichten: BerichtMetVerloop[], taken: Toewijzingstaak[], afgesloten: string[] = []) =>
    openToewijzingstaak({ berichten, taken }, afgesloten)?.reden ?? null;

  it('blijft open tot de consulent precies die taak afsluit', () => {
    const taken = [taak('1', null, 'contactgegeven beoordelen')];
    expect(open([], taken)).toBe('contactgegeven beoordelen');
    expect(open([], taken, ['1'])).toBeNull();
    expect(
      open([bericht('JU-1', weg)], [taak('1', 'JU-1', 'uitgebleven'), taak('2', 'JU-1', 'afgekeurd')], ['1']),
    ).toBe('afgekeurd');
  });

  it.each(REDENEN_DIE_VANZELF_VERDWIJNEN)('blijft open zolang het bericht wacht, ook na het afsluiten: %s', (reden) => {
    const taken = [taak('1', 'JU-1', reden)];
    expect(open([bericht('JU-1')], taken, ['1'])).toBe(reden);
    expect(open([bericht('JU-1', { ...weg, laatstePogingOp: LATER })], taken, ['1'])).toBeNull();
  });

  it.each(REDENEN_DIE_VANZELF_VERDWIJNEN)('is weg zodra de consulent het bericht introk (AUD-027): %s', (reden) => {
    expect(open([bericht('JU-1', { ingetrokken: true })], [taak('1', 'JU-1', reden)], ['1'])).toBeNull();
  });

  it('vervalt vanzelf bij een nieuwer bericht, of als het alsnog goed kwam', () => {
    expect(open([bericht('JU-1')], [taak('1', null, 'contactgegeven beoordelen')])).toBeNull();
    expect(open([bericht('JU-1', weg), bericht('JU-2')], [taak('1', 'JU-1', 'afgekeurd')])).toBeNull();
    expect(open([bericht('JU-1', { ...weg, retour: GOED })], [taak('1', 'JU-1', 'uitgebleven')])).toBeNull();
    expect(open([bericht('JU-1', weg)], [taak('1', 'JU-1', 'niet verzonden')])).toBeNull();
  });

  it('een taak over het gezag vervalt bij de eerste poging erna: toen was de toets goed', () => {
    const taken = [taak('1', 'JU-1', 'gezagsdrager veranderd')];
    expect(open([bericht('JU-1')], taken)).toBe('gezagsdrager veranderd');
    expect(open([bericht('JU-1', { laatstePogingOp: '2027-03-15T09:00:00.000Z' })], taken)).toBe(
      'gezagsdrager veranderd',
    );
    expect(open([bericht('JU-1', { laatstePogingOp: LATER })], taken)).toBeNull();
  });

  it.each(REDENEN_DIE_VANZELF_VERDWIJNEN)(
    'vervalt als het bericht is aangenomen, ook in een ronde van eerder: %s',
    (reden) => {
      // Twee verzenders: de ronde die het bericht verstuurde, begon vóór de ronde die de taak maakte (AUD-027).
      expect(
        open([bericht('JU-1', { ...weg, laatstePogingOp: '2027-03-15T09:00:00.000Z' })], [taak('1', 'JU-1', reden)]),
      ).toBe(null);
    },
  );

  it('dezelfde reden nog een keer is geen nieuwe taak, een andere of een nieuwe aanleiding wel', () => {
    const taken = [taak('1', 'JU-1', 'bron niet bereikbaar')];
    expect(isNieuweReden(taken, bericht('JU-1'), 'bron niet bereikbaar')).toBe(false);
    expect(isNieuweReden(taken, bericht('JU-1'), 'gezagsdrager veranderd')).toBe(true);
    expect(isNieuweReden(taken, bericht('JU-1', { laatstePogingOp: LATER }), 'bron niet bereikbaar')).toBe(true);
  });

  it.each([
    ['afgekeurd', true],
    ['uitgebleven', true],
    ['contactgegeven beoordelen', true],
    ['bericht niet geldig', true],
    ['niet verzonden', false],
    ['gezagsdrager veranderd', false],
    ['bron niet bereikbaar', false],
    ['niet via het berichtenverkeer', false],
  ] as const)('opnieuw versturen bij "%s": %s', (reden, mag) => {
    expect(magOpnieuwVersturen(taak('1', null, reden))).toBe(mag);
  });

  it.each(TOEWIJZINGSREDENEN)('zelf afronden bij "%s": alleen zolang het bericht nog wacht', (reden) => {
    expect(magZelfAfronden(taak('1', 'JU-1', reden))).toBe(REDENEN_DIE_VANZELF_VERDWIJNEN.some((r) => r === reden));
  });

  it('zonder open taak is er niets te versturen en niets af te ronden', () => {
    expect(magOpnieuwVersturen(null)).toBe(false);
    expect(magZelfAfronden(null)).toBe(false);
  });
});
