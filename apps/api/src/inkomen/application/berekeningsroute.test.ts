import { beforeEach, describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type Beoordeling, LEGE_BEOORDELING } from '../domain/beoordeling.js';
import { centen } from '../domain/centen.js';
import type { VastgelegdFeit } from '../domain/inkomensfeit.js';
import { HEUVELSTAD, rij, VLIETDORP as BELEID_VLIETDORP } from '../domain/parameters.testhulp.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import { InkomensinvoerGeweigerd, InkomensstandPastNiet } from './bijstand-beoordelen.js';
import { BEREKENING_VELDEN, BijstandBerekenen, type VastTeLeggen } from './bijstand-berekenen.js';
import { bijstandsaanvraag, FEITEN_VAN_NORA, GeheugenInkomenswerk } from './geheugen-inkomenswerk.testhulp.js';
import type { Inkomensmedewerker } from './inkomensmedewerker.js';

// R-065 tot en met R-067 Rekenen (docs/context/inkomen/regels.md), met de concept-cases voor zover deze stap ze raakt. Synthetische ID's.
const VLIETDORP = parseGemeente('vlietdorp', ['vlietdorp', 'heuvelstad']);
const IVO: Inkomensmedewerker = { id: 'u-ivo', gemeente: VLIETDORP, rollen: ['inkomensconsulent'] };
const BEOORDELEN = 'bijstand beoordelen';
const NU = '2027-02-22T10:00:00.000Z';
const NIETS = { andereKosten: [], eerdereKosten: null, verlaging: null } as const;

let opslag: GeheugenInkomenswerk;
let rekenen: BijstandBerekenen;

const ja = { antwoord: 'ja', toelichting: '' } as const;
const ALLES_JA: Beoordeling = { ...LEGE_BEOORDELING, kosten: ja, noodzaak: ja, omstandigheden: ja };

const feit = (waarde: object, volgnummer: number, anders: object = {}): VastgelegdFeit =>
  ({
    ...waarde,
    volgnummer,
    geldtVanaf: kalenderdatum('2027-01-01'),
    bekendOp: kalenderdatum('2027-02-22'),
    vervangt: null,
    herkomst: 'medewerker',
    vastgelegdOp: NU,
    ...anders,
  }) as VastgelegdFeit;

/** V-I3: IA-1 ligt bij Ivo, met een inkomen van € 1.800,00 en een eigen bijdrage van € 424,00, en elke vraag is met ja beantwoord. */
beforeEach(() => {
  opslag = new GeheugenInkomenswerk();
  rekenen = new BijstandBerekenen(opslag, () => NU);
  opslag.aanvragen = [{ gemeente: 'vlietdorp', aanvraag: bijstandsaanvraag('IA-1') }];
  opslag.toewijzingen = [
    { aanvraag: 'IA-1', nummer: 1, consulent: 'u-ivo', reden: null, toelichting: null, actor: 'u-tessa', tijdstip: NU },
  ];
  opslag.oppakkingen = [{ aanvraag: 'IA-1', nummer: 1 }];
  opslag.beoordelingen = [{ aanvraag: 'IA-1', versie: 1, beoordeling: ALLES_JA, tijdstip: NU, actor: 'u-ivo' }];
  opslag.feiten['IA-1'] = [
    ...FEITEN_VAN_NORA,
    feit({ soort: 'inkomen', bedrag: 180_000 }, 4, { vervangt: 1 }),
    feit({ soort: 'eigen bijdrage', bedrag: 42_400 }, 5, { geldtVanaf: kalenderdatum('2027-02-01') }),
  ];
});

const vast = (anders: Partial<VastTeLeggen> = {}): VastTeLeggen => ({
  ...NIETS,
  gezien: 0,
  bijstand: centen(4_996),
  ...anders,
});
const audit = () => opslag.audit.map(({ regel: r }) => [r.actor, r.handeling, r.objecttype, r.objectId, r.doel]);

describe('rekenen (R-065 tot en met R-067)', () => {
  it('V-I3: op proef, en daarna vastleggen; een proef legt niets vast', async () => {
    const proef = await rekenen.proef(IVO, 'IA-1', NIETS);
    expect(proef).toMatchObject({ soort: 'berekend', berekening: { draagkracht: 37_404, bijstand: 4_996 } });
    expect(opslag.berekeningen).toEqual([]);

    const na = await rekenen.legVast(IVO, 'IA-1', vast());
    expect(Object.keys(na).sort()).toEqual([...BEREKENING_VELDEN].sort());
    expect(na).toMatchObject({ aanvraag: 'IA-1', volgnummer: 1, vastgelegdOp: NU, verouderd: false });
    expect(na.berekening).toEqual(proef.soort === 'berekend' && proef.berekening);
    // Leefvorm en vermogen uit het formulier, het verbeterde inkomen en de eigen bijdrage.
    expect(opslag.berekeningen[0]?.feiten).toEqual([2, 3, 4, 5]);
    expect(audit()).toEqual([
      ['u-ivo', 'proefberekenen', 'inkomensberekening', 'IA-1', BEOORDELEN],
      ['u-ivo', 'vastleggen', 'inkomensberekening', 'IA-1/1', BEOORDELEN],
    ]);
  });

  it('zonder berekening is er niets te zien, en dat is niet verouderd', async () => {
    expect(await rekenen.inzien(IVO, 'IA-1')).toMatchObject({
      volgnummer: 0,
      vastgelegdOp: null,
      berekening: null,
      verouderd: false,
    });
    expect(audit()).toEqual([['u-ivo', 'raadplegen', 'inkomensberekening', 'IA-1', BEOORDELEN]]);
  });

  it('V-I7: na een correctie van de norm blijft de berekening staan, en is te zien dat ze verouderd is', async () => {
    await rekenen.legVast(IVO, 'IA-1', vast());
    const correctie = rij('norm alleenstaande', 145_005, {
      id: 'correctie',
      geregistreerdOp: new Date('2027-02-22T11:00:00Z'),
    });
    opslag.parameters = [...opslag.parameters, correctie];

    const na = await rekenen.inzien(IVO, 'IA-1');
    expect(na).toMatchObject({ verouderd: true, berekening: { draagkracht: 37_404, bijstand: 4_996 } });
    expect(await rekenen.proef(IVO, 'IA-1', NIETS)).toMatchObject({
      berekening: { draagkracht: 35_964, bijstand: 6_436 },
    });
    // Wie nog het oude bedrag op het scherm heeft, legt het nieuwe niet ongezien vast.
    await expect(rekenen.legVast(IVO, 'IA-1', vast({ gezien: 1 }))).rejects.toEqual(
      new InkomensstandPastNiet('uitkomst veranderd'),
    );
    const tweede = await rekenen.legVast(IVO, 'IA-1', vast({ gezien: 1, bijstand: centen(6_436) }));
    expect(tweede).toMatchObject({ volgnummer: 2, verouderd: false });
    expect(opslag.berekeningen.map((b) => b.berekening.bijstand)).toEqual([4_996, 6_436]);
  });

  it('een nieuw feit of een ander antwoord maakt haar ook verouderd', async () => {
    await rekenen.legVast(IVO, 'IA-1', vast());
    const [feiten, beoordelingen] = [opslag.feiten['IA-1'] ?? [], opslag.beoordelingen];

    // Hetzelfde bedrag, maar een ander feit.
    opslag.feiten['IA-1'] = [...feiten, feit({ soort: 'inkomen', bedrag: 180_000 }, 6, { vervangt: 4 })];
    expect((await rekenen.inzien(IVO, 'IA-1')).verouderd).toBe(true);

    opslag.feiten['IA-1'] = feiten;
    expect((await rekenen.inzien(IVO, 'IA-1')).verouderd).toBe(false);
    opslag.beoordelingen = [
      ...beoordelingen,
      { aanvraag: 'IA-1', versie: 2, beoordeling: LEGE_BEOORDELING, tijdstip: NU, actor: 'u-ivo' },
    ];
    expect((await rekenen.inzien(IVO, 'IA-1')).verouderd).toBe(true);
  });

  it('een andere toelichting bij dezelfde antwoorden maakt haar niet verouderd, ook niet na een nee ertussen', async () => {
    await rekenen.legVast(IVO, 'IA-1', vast());
    const versie = (versie: number, beoordeling: Beoordeling) => {
      opslag.beoordelingen = [
        ...opslag.beoordelingen,
        { aanvraag: 'IA-1', versie, beoordeling, tijdstip: NU, actor: 'u-ivo' },
      ];
    };

    versie(2, { ...ALLES_JA, noodzaak: { antwoord: 'nee', toelichting: 'Synthetisch: niet nodig.' } });
    expect((await rekenen.inzien(IVO, 'IA-1')).verouderd).toBe(true);
    versie(3, { ...ALLES_JA, noodzaak: { antwoord: 'ja', toelichting: 'Synthetisch: toch nodig.' } });
    expect((await rekenen.inzien(IVO, 'IA-1')).verouderd).toBe(false);
  });

  it('andere kosten gaan van de draagkracht af, en elk bedrag heeft een herkomst', async () => {
    const andereKosten = [{ bedrag: centen(10_500), herkomst: 'Synthetische nota' }];
    const na = await rekenen.legVast(IVO, 'IA-1', vast({ andereKosten, bijstand: centen(15_496) }));
    expect(na.berekening).toMatchObject({ draagkrachtNogOver: 26_904, zelfTeDragen: 26_904, invoer: { andereKosten } });
    expect(na.verouderd).toBe(false);

    const zonder = [{ bedrag: centen(10_500), herkomst: ' ' }];
    await expect(
      rekenen.legVast(IVO, 'IA-1', vast({ gezien: 1, andereKosten: zonder, bijstand: centen(15_496) })),
    ).rejects.toEqual(new InkomensinvoerGeweigerd('bedrag zonder herkomst'));
    expect(JSON.stringify(opslag.audit)).not.toMatch(/nota|10500/);
  });

  it('V-I5: vraagt de drempel om eerdere kosten, dan is er zonder dat bedrag niets vast te leggen', async () => {
    opslag.parameters = HEUVELSTAD;
    opslag.feiten['IA-1'] = [
      ...FEITEN_VAN_NORA,
      feit({ soort: 'eigen bijdrage', bedrag: 10_500 }, 4, { geldtVanaf: kalenderdatum('2027-02-01') }),
    ];
    const bijstand = centen(10_500);

    expect(await rekenen.proef(IVO, 'IA-1', NIETS)).toMatchObject({
      berekening: { bijstand: 10_500, drempel: { uitkomst: 'eerdere kosten nodig', drempelbedrag: 18_100 } },
    });
    await expect(rekenen.legVast(IVO, 'IA-1', vast({ bijstand }))).rejects.toEqual(
      new InkomensinvoerGeweigerd('eerdere kosten nodig'),
    );
    const eerdereKosten = { bedrag: centen(0), herkomst: 'geen, volgens de inwoner' };
    expect(await rekenen.legVast(IVO, 'IA-1', vast({ bijstand, eerdereKosten }))).toMatchObject({
      berekening: { bijstand: 10_500, drempel: { uitkomst: 'weigeren kan' } },
    });
  });
});

describe('niet te rekenen', () => {
  const geweigerd = (reden: InkomensstandPastNiet['reden']) => new InkomensstandPastNiet(reden);

  it('V-I19: zonder norm staat er wat er ontbreekt, en is er niets vast te leggen', async () => {
    opslag.parameters = BELEID_VLIETDORP.filter((r) => r.naam !== 'norm alleenstaande');
    expect(await rekenen.proef(IVO, 'IA-1', NIETS)).toEqual({
      soort: 'parameters ontbreken',
      dag: '2027-02-01',
      namen: ['norm alleenstaande'],
    });
    await expect(rekenen.legVast(IVO, 'IA-1', vast())).rejects.toEqual(geweigerd('parameters ontbreken'));
    expect(opslag.berekeningen).toEqual([]);
    expect(audit().at(-1)?.slice(1, 4)).toEqual(['vastleggen geweigerd', 'inkomensberekening', 'IA-1']);
  });

  it('een inkomen dat na de aanvraag pas geldt, telt niet: dan ontbreekt het', async () => {
    opslag.feiten['IA-1'] = (opslag.feiten['IA-1'] ?? []).map((f) =>
      f.volgnummer === 4 ? { ...f, geldtVanaf: kalenderdatum('2027-03-01') } : f,
    );
    expect(await rekenen.proef(IVO, 'IA-1', NIETS)).toEqual({ soort: 'feiten ontbreken', feiten: ['inkomen'] });
  });

  it('alleen als elke vraag met ja is beantwoord, binnen de route en na het oppakken', async () => {
    const [beoordelingen, oppakkingen] = [opslag.beoordelingen, opslag.oppakkingen];
    opslag.beoordelingen = [];
    await expect(rekenen.proef(IVO, 'IA-1', NIETS)).rejects.toEqual(geweigerd('beoordeling niet klaar'));
    expect(audit().at(-1)?.[1]).toBe('proefberekenen geweigerd');

    opslag.beoordelingen = beoordelingen;
    opslag.oppakkingen = [];
    await expect(rekenen.legVast(IVO, 'IA-1', vast())).rejects.toEqual(geweigerd('nog niet opgepakt'));

    opslag.oppakkingen = oppakkingen;
    opslag.aanvragen = [
      { gemeente: 'vlietdorp', aanvraag: bijstandsaanvraag('IA-1', { buitenDeRoute: ['jonger dan 21'] }) },
    ];
    await expect(rekenen.proef(IVO, 'IA-1', NIETS)).rejects.toEqual(geweigerd('buiten de route'));
  });

  it('V-I14: niet jouw aanvraag bestaat voor jou niet', async () => {
    for (const ander of [
      { ...IVO, id: 'u-imre' },
      { ...IVO, rollen: ['consulent'] },
    ]) {
      await expect(rekenen.inzien(ander, 'IA-1')).rejects.toBeInstanceOf(InkomensaanvraagNietGevonden);
      await expect(rekenen.proef(ander, 'IA-1', NIETS)).rejects.toBeInstanceOf(InkomensaanvraagNietGevonden);
      await expect(rekenen.legVast(ander, 'IA-1', vast())).rejects.toBeInstanceOf(InkomensaanvraagNietGevonden);
    }
    expect(opslag.berekeningen).toEqual([]);
  });

  it('legde een ander scherm intussen vast, dan verandert er niets', async () => {
    await rekenen.legVast(IVO, 'IA-1', vast());
    await expect(rekenen.legVast(IVO, 'IA-1', vast())).rejects.toEqual(geweigerd('berekening veranderd'));
    expect(opslag.berekeningen).toHaveLength(1);
  });
});
