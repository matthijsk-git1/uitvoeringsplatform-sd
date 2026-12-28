import { beforeEach, describe, expect, it } from 'vitest';
import { GeheugenInhoudsopslag } from '../../documentinhoud/application/geheugen-inhoudsopslag.testhulp.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type Beoordeling, LEGE_BEOORDELING } from '../domain/beoordeling.js';
import { centen } from '../domain/centen.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import { BEOORDELING_VELDEN } from './beoordeling-lezen.js';
import { BijstandBeoordelen, type NieuwFeit, type NieuwRaadsbesluit } from './bijstand-beoordelen.js';
import { InkomensinvoerGeweigerd, InkomensstandPastNiet } from './inkomensfouten.js';
import { BijstandBehandelen } from './bijstand-behandelen.js';
import { bijstandsaanvraag, GeheugenInkomenswerk } from './geheugen-inkomenswerk.testhulp.js';
import type { Inkomensmedewerker } from './inkomensmedewerker.js';

// R-060, R-063 en R-064 Beoordelen (docs/context/inkomen/regels.md), met de concept-cases voor zover deze stap ze raakt. Synthetische ID's.
const VLIETDORP = parseGemeente('vlietdorp', ['vlietdorp', 'heuvelstad']);
const IVO: Inkomensmedewerker = { id: 'u-ivo', gemeente: VLIETDORP, rollen: ['inkomensconsulent'] };
const IMRE: Inkomensmedewerker = { ...IVO, id: 'u-imre' };
const BEOORDELEN = 'bijstand beoordelen';
const VANDAAG = kalenderdatum('2027-02-22');
const NU = '2027-02-22T10:00:00.000Z';

let opslag: GeheugenInkomenswerk;
let beoordelen: BijstandBeoordelen;

beforeEach(() => {
  opslag = new GeheugenInkomenswerk();
  beoordelen = new BijstandBeoordelen(opslag, () => NU);
  zetKlaar();
});

/** IA-1 ligt bij Ivo, en hij pakte haar op. */
function zetKlaar(anders: Parameters<typeof bijstandsaanvraag>[1] = {}) {
  opslag.aanvragen = [{ gemeente: 'vlietdorp', aanvraag: bijstandsaanvraag('IA-1', anders) }];
  opslag.toewijzingen = [
    {
      aanvraag: 'IA-1',
      nummer: 1,
      consulent: 'u-ivo',
      reden: null,
      toelichting: null,
      actor: 'u-tessa',
      tijdstip: '2027-02-09T09:00:00.000Z',
    },
  ];
  opslag.oppakkingen = [{ aanvraag: 'IA-1', nummer: 1 }];
}

const ja = { antwoord: 'ja', toelichting: '' } as const;
const ALLES_JA: Beoordeling = { ...LEGE_BEOORDELING, kosten: ja, noodzaak: ja, omstandigheden: ja };

/** Het besluit van de Raad uit V-I1. */
const raadsbesluit = (
  anders: Partial<Omit<NieuwRaadsbesluit, 'besluit'>> & { besluit?: Partial<NieuwRaadsbesluit['besluit']> } = {},
): NieuwRaadsbesluit => ({
  gezien: 3,
  bekendOp: VANDAAG,
  vervangt: null,
  eigenBijdrage: centen(19_600),
  ...anders,
  besluit: {
    datum: kalenderdatum('2027-02-01'),
    kenmerk: '4AB1234',
    soort: 'gewone toevoeging',
    verlaging: true,
    ontvangenDoorAdvocaat: null,
    ...anders.besluit,
  },
});
const inkomen = (bedrag: number, anders: Partial<NieuwFeit> = {}): NieuwFeit => ({
  waarde: { soort: 'inkomen', bedrag: centen(bedrag) },
  geldtVanaf: kalenderdatum('2027-01-01'),
  gezien: 3,
  bekendOp: VANDAAG,
  vervangt: 1,
  ...anders,
});
const audit = () => opslag.audit.map(({ regel: r }) => [r.actor, r.handeling, r.objecttype, r.objectId, r.doel]);

describe('de vragen beantwoorden (R-063)', () => {
  it('V-I1: elke keer opslaan is een versie, en met de eigen bijdrage erbij volgt de berekening', async () => {
    const leeg = await beoordelen.inzien(IVO, 'IA-1');
    expect(Object.keys(leeg).sort()).toEqual([...BEOORDELING_VELDEN, 'zaakkop'].sort());
    expect(leeg).toMatchObject({
      versie: 0,
      opgeslagenOp: null,
      uitkomst: { uitkomst: 'onvolledig', ontbreekt: ['kosten'] },
      raadsbesluit: null,
      opTijd: null,
      melding: null,
      vermogensgrens: 826_500,
    });

    const eerste = await beoordelen.slaOp(IVO, 'IA-1', 0, { ...LEGE_BEOORDELING, kosten: ja });
    expect(eerste).toMatchObject({ versie: 1, opgeslagenOp: NU, uitkomst: { ontbreekt: ['noodzaak'] } });
    const tweede = await beoordelen.slaOp(IVO, 'IA-1', 1, ALLES_JA);
    expect(tweede.uitkomst).toEqual({ uitkomst: 'onvolledig', ontbreekt: ['eigen bijdrage'] });

    const met = await beoordelen.legRaadsbesluitVast(IVO, 'IA-1', raadsbesluit());
    expect(met).toMatchObject({
      versie: 2,
      uitkomst: { uitkomst: 'rekenen' },
      raadsbesluit: {
        eigenBijdrage: 19_600,
        volgnummer: 4,
        kenmerk: '4AB1234',
        signalen: [],
        nieuwBesluitTotEnMet: '2027-03-15',
      },
      opTijd: { uitkomst: 'op tijd', uiterlijk: '2027-05-01' },
    });
    expect(opslag.beoordelingen.map((b) => [b.versie, b.actor])).toEqual([
      [1, 'u-ivo'],
      [2, 'u-ivo'],
    ]);
    expect(audit()).toEqual([
      ['u-ivo', 'raadplegen', 'inkomensbeoordeling', 'IA-1', BEOORDELEN],
      ['u-ivo', 'opslaan', 'inkomensbeoordeling', 'IA-1', BEOORDELEN],
      ['u-ivo', 'opslaan', 'inkomensbeoordeling', 'IA-1', BEOORDELEN],
      ['u-ivo', 'vastleggen', 'inkomensfeit', 'IA-1/4', BEOORDELEN],
    ]);
  });

  it('sloeg een ander scherm intussen op, dan gaat er niets verloren', async () => {
    await beoordelen.slaOp(IVO, 'IA-1', 0, ALLES_JA);
    await expect(beoordelen.slaOp(IVO, 'IA-1', 0, LEGE_BEOORDELING)).rejects.toEqual(
      new InkomensstandPastNiet('beoordeling veranderd'),
    );
    expect(opslag.beoordelingen).toHaveLength(1);
    expect(audit().at(-1)?.[1]).toBe('opslaan geweigerd');
  });

  it('een invoerfout zegt de reden, en er is niets opgeslagen', async () => {
    const nee = { ...LEGE_BEOORDELING, kosten: { antwoord: 'nee', toelichting: '' } } as const;
    await expect(beoordelen.slaOp(IVO, 'IA-1', 0, nee)).rejects.toEqual(
      new InkomensinvoerGeweigerd('nee zonder toelichting'),
    );
    expect(opslag.beoordelingen).toEqual([]);
  });

  it('V-I16: buiten de route beoordeelt het systeem niets', async () => {
    zetKlaar({ buitenDeRoute: ['pensioenleeftijd'] });
    expect(await beoordelen.inzien(IVO, 'IA-1')).toMatchObject({ uitkomst: null, buitenDeRoute: ['pensioenleeftijd'] });
    await expect(beoordelen.slaOp(IVO, 'IA-1', 0, ALLES_JA)).rejects.toEqual(
      new InkomensstandPastNiet('buiten de route'),
    );
  });
});

describe('het besluit van de Raad overnemen (R-060, R-064)', () => {
  it('V-I2: zonder verlaging een signaal, en het bedrag blijft dat van de Raad', async () => {
    const met = await beoordelen.legRaadsbesluitVast(
      IVO,
      'IA-1',
      raadsbesluit({ eigenBijdrage: centen(26_800), besluit: { verlaging: false } }),
    );
    expect(met.raadsbesluit).toMatchObject({ eigenBijdrage: 26_800, signalen: ['verlaging ontbreekt'] });
  });

  it('V-I13: te laat is geen afwijzing; V-I24: een eerdere melding maakt de aanvraag op tijd', async () => {
    zetKlaar({ datumVanOntvangst: kalenderdatum('2027-02-20') });
    await beoordelen.slaOp(IVO, 'IA-1', 0, ALLES_JA);
    const oud = raadsbesluit({ besluit: { datum: kalenderdatum('2026-11-10') } });
    const laat = await beoordelen.legRaadsbesluitVast(IVO, 'IA-1', oud);
    expect(laat).toMatchObject({
      opTijd: { uitkomst: 'te laat', uiterlijk: '2027-02-10' },
      uitkomst: { uitkomst: 'onvolledig', ontbreekt: ['uitzondering'] },
    });

    const melding = { gemeldOp: kalenderdatum('2027-02-10'), reden: ' Belde de gemeente ' };
    const gemeld = await beoordelen.legMeldingVast(IVO, 'IA-1', melding);
    expect(gemeld).toMatchObject({
      opTijd: { uitkomst: 'op tijd' },
      uitkomst: { uitkomst: 'rekenen' },
      melding: { gemeldOp: '2027-02-10', reden: 'Belde de gemeente' },
    });
    expect(audit().at(-1)).toEqual(['u-ivo', 'vastleggen', 'inkomensmelding', 'IA-1', BEOORDELEN]);
    // Nog een keer hetzelfde verandert niets.
    await beoordelen.legMeldingVast(IVO, 'IA-1', melding);
    expect(opslag.meldingen).toHaveLength(1);
    expect(audit()).toHaveLength(3);
  });

  it('een correctie telt, en het eerste besluit blijft staan', async () => {
    await beoordelen.legRaadsbesluitVast(IVO, 'IA-1', raadsbesluit({ eigenBijdrage: centen(16_900) }));
    const goed = await beoordelen.legRaadsbesluitVast(IVO, 'IA-1', raadsbesluit({ gezien: 4, vervangt: 4 }));
    expect(goed.raadsbesluit).toMatchObject({ eigenBijdrage: 19_600, volgnummer: 5 });
    expect(goed.feiten.map((f) => [f.volgnummer, f.soort, f.herkomst, f.telt])).toEqual([
      [1, 'inkomen', 'inwoner', true],
      [2, 'vermogen', 'inwoner', true],
      [3, 'leefvorm', 'inwoner', true],
      [4, 'eigen bijdrage', 'medewerker', false],
      [5, 'eigen bijdrage', 'medewerker', true],
    ]);
  });

  it.each([
    ['een datum in de toekomst', { besluit: { datum: kalenderdatum('2027-02-23') } }, 'datum in de toekomst'],
    ['later gehoord dan vandaag', { bekendOp: kalenderdatum('2027-02-23') }, 'bekend op in de toekomst'],
    ['een correctie van iets anders', { vervangt: 1 }, 'correctie van een onbekend feit'],
  ] as const)('%s: niets opgeslagen', async (_, anders, reden) => {
    await expect(beoordelen.legRaadsbesluitVast(IVO, 'IA-1', raadsbesluit(anders))).rejects.toEqual(
      new InkomensinvoerGeweigerd(reden),
    );
    expect([opslag.feiten, opslag.raadsbesluiten]).toEqual([{}, []]);
    expect(audit()).toEqual([['u-ivo', 'vastleggen geweigerd', 'inkomensfeit', 'IA-1', BEOORDELEN]]);
  });

  it.each([
    ['op de dag van de aanvraag', '2027-02-08', 'Belde', 'melding niet vóór de aanvraag'],
    ['zonder reden', '2027-02-01', '  ', 'geen reden'],
    ['met een te lange reden', '2027-02-01', 'x'.repeat(501), 'reden te lang'],
  ] as const)('een eerdere melding %s kan niet', async (_, gemeldOp, reden, fout) => {
    const melding = { gemeldOp: kalenderdatum(gemeldOp), reden };
    await expect(beoordelen.legMeldingVast(IVO, 'IA-1', melding)).rejects.toEqual(new InkomensinvoerGeweigerd(fout));
  });
});

describe('feiten vastleggen (ADR-0047)', () => {
  it('een ander inkomen, over drie maanden; wat de inwoner invulde blijft staan', async () => {
    const waarde = { soort: 'inkomen', bedrag: centen(180_000), overDrieMaanden: true } as const;
    const met = await beoordelen.legFeitVast(
      IVO,
      'IA-1',
      inkomen(0, { waarde, geldtVanaf: kalenderdatum('2026-11-01') }),
    );
    expect(met.feiten.at(-1)).toEqual({
      ...waarde,
      volgnummer: 4,
      geldtVanaf: '2026-11-01',
      bekendOp: '2027-02-22',
      vervangt: 1,
      herkomst: 'medewerker',
      vastgelegdOp: NU,
      telt: true,
    });
    expect(met.feiten[0]).toMatchObject({ bedrag: 144_805, telt: false });
  });

  it('kwam er intussen een feit bij, dan is er niets opgeslagen', async () => {
    await beoordelen.legFeitVast(IVO, 'IA-1', inkomen(150_000));
    await expect(beoordelen.legFeitVast(IVO, 'IA-1', inkomen(160_000))).rejects.toEqual(
      new InkomensstandPastNiet('feiten veranderd'),
    );
    expect(opslag.feiten['IA-1']).toHaveLength(4);
  });

  it('woont de inwoner toch samen, dan valt de aanvraag buiten de route, ook in de werkvoorraad; en andersom', async () => {
    const zaken = new BijstandBehandelen(opslag, new GeheugenInhoudsopslag(), () => NU);
    const leefvorm = (waarde: 'alleen' | 'met partner', gezien: number): NieuwFeit =>
      inkomen(0, {
        waarde: { soort: 'leefvorm', leefvorm: waarde },
        geldtVanaf: kalenderdatum('2027-02-08'),
        gezien,
        vervangt: gezien,
      });
    const samen = await beoordelen.legFeitVast(IVO, 'IA-1', leefvorm('met partner', 3));
    expect(samen).toMatchObject({ buitenDeRoute: ['niet alleenstaand'], uitkomst: null });
    expect((await zaken.werkvoorraad(IVO))[0]?.buitenDeRoute).toEqual(['niet alleenstaand']);
    const alleen = await beoordelen.legFeitVast(IVO, 'IA-1', leefvorm('alleen', 4));
    expect(alleen.buitenDeRoute).toEqual([]);
  });

  it.each([
    ['niet boven de grens, met een bedrag', 826_500, 826_500, 'vermogen niet boven de grens'],
    ['met een oude grens op het scherm', 800_000, null, 'grens gewijzigd'],
  ] as const)('vermogen %s kan niet', async (_, grens, bedrag, fout) => {
    const waarde = {
      soort: 'vermogen',
      getoondeGrens: centen(grens),
      bedrag: bedrag === null ? null : centen(bedrag),
    } as const;
    const feit = inkomen(0, { waarde, geldtVanaf: kalenderdatum('2027-02-08'), vervangt: 2 });
    await expect(beoordelen.legFeitVast(IVO, 'IA-1', feit)).rejects.toEqual(new InkomensinvoerGeweigerd(fout));
    opslag.parameters = [];
    await expect(beoordelen.legFeitVast(IVO, 'IA-1', feit)).rejects.toEqual(
      new InkomensinvoerGeweigerd('geen vermogensgrens bekend'),
    );
  });

  it('een bedrag, een kenmerk en een toelichting staan nooit in de audit of in een foutmelding (IN-I6)', async () => {
    const MERK = 'MERKWOORD';
    await beoordelen.legRaadsbesluitVast(IVO, 'IA-1', raadsbesluit({ besluit: { kenmerk: MERK } }));
    await beoordelen.legMeldingVast(IVO, 'IA-1', { gemeldOp: kalenderdatum('2027-02-01'), reden: MERK });
    await beoordelen.slaOp(IVO, 'IA-1', 0, { ...LEGE_BEOORDELING, kosten: { antwoord: 'nee', toelichting: MERK } });
    const fout = await beoordelen.legFeitVast(IVO, 'IA-1', inkomen(987_654)).catch(String);
    expect(`${JSON.stringify(opslag.audit)} ${String(fout)}`).not.toMatch(/MERKWOORD|19600|987654/);
  });
});

describe('wie mag dit', () => {
  const elkWerk: [string, (wie: Inkomensmedewerker) => Promise<unknown>][] = [
    ['inzien', (wie) => beoordelen.inzien(wie, 'IA-1')],
    ['opslaan', (wie) => beoordelen.slaOp(wie, 'IA-1', 0, ALLES_JA)],
    ['een feit', (wie) => beoordelen.legFeitVast(wie, 'IA-1', inkomen(150_000))],
    ['een raadsbesluit', (wie) => beoordelen.legRaadsbesluitVast(wie, 'IA-1', raadsbesluit())],
    [
      'een melding',
      (wie) => beoordelen.legMeldingVast(wie, 'IA-1', { gemeldOp: kalenderdatum('2027-02-01'), reden: 'Belde' }),
    ],
  ];

  it.each(elkWerk)(
    'V-I14: %s kan alleen de consulent van de aanvraag; elke weigering heeft een auditregel',
    async (_, werk) => {
      const anderen: Inkomensmedewerker[] = [
        IMRE,
        { ...IVO, rollen: ['consulent'] },
        { ...IVO, rollen: ['inkomensteamleider'] },
        { ...IVO, gemeente: parseGemeente('heuvelstad', ['heuvelstad']) },
      ];
      for (const ander of anderen) await expect(werk(ander)).rejects.toEqual(new InkomensaanvraagNietGevonden());
      expect(opslag.audit.map(({ regel }) => regel.handeling.endsWith(' geweigerd'))).toEqual(anderen.map(() => true));
      expect([opslag.beoordelingen, opslag.feiten, opslag.raadsbesluiten, opslag.meldingen]).toEqual([[], {}, [], []]);
    },
  );

  it.each(elkWerk.slice(1))('%s kan pas na het oppakken', async (_, werk) => {
    opslag.oppakkingen = [];
    await expect(werk(IVO)).rejects.toEqual(new InkomensstandPastNiet('nog niet opgepakt'));
  });
});
