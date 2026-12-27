import { beforeEach, describe, expect, it } from 'vitest';
import { GeheugenInhoudsopslag } from '../../documentinhoud/application/geheugen-inhoudsopslag.testhulp.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Systeemstand } from '../domain/betaling.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import { BijstandBehandelen } from './bijstand-behandelen.js';
import { InkomensstandPastNiet } from './inkomensfouten.js';
import { BijstandBetalen } from './bijstand-betalen.js';
import { DOSSIER_VELDEN, InkomensdossierNietTeSluiten, InkomensdossierSluiten } from './dossier-sluiten.js';
import type { Inkomenscategorie } from '../domain/bewaring.js';
import type { GeheugenInkomenswerk } from './geheugen-inkomenswerk.testhulp.js';
import type { Inkomensmedewerker } from './inkomensmedewerker.js';
import { InkomenswerkVerdelen } from './inkomenswerk-verdelen.js';
import { IVO, TERUG, VERLAAGD, VLIETDORP, Vervolgopstelling } from './vervolgopstelling.testhulp.js';

// R-071 Een dossier sluiten (docs/context/inkomen/regels.md; ADR-0047; V-I15). Synthetische ID's.

const BEOORDELEN = 'bijstand beoordelen';
const VERDELEN = 'inkomen werk verdelen';
const TESSA: Inkomensmedewerker = { id: 'u-tessa', gemeente: VLIETDORP, rollen: ['inkomensteamleider'] };
const ISA: Inkomensmedewerker = { id: 'u-isa', gemeente: VLIETDORP, rollen: ['inkomensconsulent'] };
const UDO: Inkomensmedewerker = { id: 'u-udo', gemeente: VLIETDORP, rollen: ['uitkeringsadministrateur'] };
const SLUITDAG = '2027-03-22T10:00:00.000Z';

let proef: Vervolgopstelling;
let opslag: GeheugenInkomenswerk;
let sluiten: InkomensdossierSluiten;
let zaken: BijstandBehandelen;
let verdelen: InkomenswerkVerdelen;

const opstellen = () => {
  ({ opslag } = proef);
  opslag.teams = [
    { gemeente: 'vlietdorp', id: 'inkomen', naam: 'Team Inkomen', leiders: ['u-tessa'], consulenten: ['u-ivo'] },
  ];
  opslag.bewaarcategorieen = [TIEN_JAAR];
  sluiten = new InkomensdossierSluiten(opslag, () => proef.nu);
  zaken = new BijstandBehandelen(opslag, new GeheugenInhoudsopslag(), () => proef.nu);
  verdelen = new InkomenswerkVerdelen(opslag, () => proef.nu);
};
/** Het financiële systeem zegt hoe het met de laatste opdracht staat. */
const betaald = (systeemstand: Systeemstand, uitgevoerdOp?: string) => {
  const kenmerk = opslag.betaalopdrachten.at(-1)?.kenmerk ?? '';
  opslag.betaalverloop[kenmerk] = { pogingen: [], systeemstand, weigerreden: null, uitgevoerdOp };
  return kenmerk;
};
const sluit = () => sluiten.sluit(IVO, 'IA-1');
/** Alleen voor een toekenning: bij een ander besluit heeft deze gemeente geen termijn. */
const TIEN_JAAR: Inkomenscategorie = {
  nummer: '8.1',
  omschrijving: 'Synthetisch verstrekt',
  grondslag: 'Synthetisch',
  resultaat: 'verstrekt',
  termijn: { jaren: 10 },
};
const openstaand = async () => (await sluiten.inzien(IVO, 'IA-1')).openstaand;
const isGesloten = async () => (await sluiten.inzien(IVO, 'IA-1')).geslotenOp !== null;

beforeEach(async () => {
  proef = new Vervolgopstelling();
  opstellen();
  await proef.besluit();
  proef.nu = SLUITDAG;
  opslag.audit = [];
});

describe('sluiten (R-071)', () => {
  it('V-I15, punt 1: zolang de betaling niet is uitgevoerd kan het niet, en het antwoord zegt waarom', async () => {
    betaald('aangenomen');
    await expect(sluit()).rejects.toEqual(new InkomensdossierNietTeSluiten(['betaling niet uitgevoerd']));
    expect(await sluiten.inzien(IVO, 'IA-1')).toMatchObject({
      geslotenOp: null,
      openstaand: ['betaling niet uitgevoerd'],
    });
    expect(opslag.sluitingen).toEqual([]);
    expect(proef.audit()).toEqual([
      ['u-ivo', 'dossier sluiten geweigerd', 'inkomensaanvraag', 'IA-1', BEOORDELEN],
      ['u-ivo', 'raadplegen', 'inkomensaanvraag', 'IA-1', BEOORDELEN],
    ]);
  });

  it('V-I15, punt 2: daarna sluit Ivo het, met wat er dan ligt', async () => {
    const betaling = betaald('uitgevoerd', '2027-03-20T08:00:00.000Z');
    const gesloten = await sluit();
    expect(Object.keys(gesloten).sort()).toEqual([...DOSSIER_VELDEN].sort());
    expect(gesloten).toEqual({
      zaakkop: expect.objectContaining({ besluit: 'bekendgemaakt', sluitenNodig: false }) as unknown,
      aanvraag: 'IA-1',
      zaaknummer: expect.any(String) as string,
      geslotenOp: SLUITDAG,
      openstaand: [],
      sluitenVanaf: null,
      bezwaarTot: '2027-04-12',
      bewaring: {
        categorie: { nummer: '8.1', omschrijving: 'Synthetisch verstrekt' },
        grondslag: 'Synthetisch',
        termijn: { jaren: 10 },
        vroegsteDagVanVernietigen: '2037-03-22',
        houdtTegen: null,
      },
    });
    expect(opslag.sluitingen).toEqual([{ aanvraag: 'IA-1', feit: 4, betaling, actor: 'u-ivo', tijdstip: SLUITDAG }]);
    expect(proef.audit()).toEqual([['u-ivo', 'dossier sluiten', 'inkomensaanvraag', 'IA-1', BEOORDELEN]]);
    await expect(sluit()).rejects.toEqual(new InkomensstandPastNiet('dossier al gesloten'));
    expect(opslag.sluitingen).toHaveLength(1);
  });

  it('een aanvraag zonder besluit is niet te sluiten', async () => {
    proef = new Vervolgopstelling();
    opstellen();
    await expect(sluit()).rejects.toEqual(new InkomensdossierNietTeSluiten(['besluit niet bekendgemaakt']));
  });

  it('een besluit dat nog op de post moet, houdt het tegen', async () => {
    proef = new Vervolgopstelling(null);
    opstellen();
    await proef.besluit('nee');
    expect(await openstaand()).toEqual(['besluit niet bekendgemaakt']);
  });

  it('een afwijzing sluit zonder betaling', async () => {
    proef = new Vervolgopstelling();
    opstellen();
    await proef.besluit('nee');
    // V-I15, punt 4: geen rij voor een afwijzing, dus geen termijn.
    expect(await sluit()).toMatchObject({ geslotenOp: proef.nu, bewaring: 'geen categorie' });
    expect(opslag.sluitingen).toMatchObject([{ betaling: null }]);
  });

  it('een bericht waarvan de e-mail nog niet weg is en een open taak houden het tegen', async () => {
    betaald('uitgevoerd');
    opslag.openBerichten = [{ aanvraag: 'IA-1', toegankelijkOp: '2027-03-01T10:00:00.000Z' }];
    proef.nu = '2027-05-10T10:00:00.000Z';
    await proef.leg(VERLAAGD, 4);
    await expect(sluit()).rejects.toEqual(new InkomensdossierNietTeSluiten(['mail niet verstuurd', 'open taak']));
  });
});

describe('V-I29: een geweigerde betaling die buiten het systeem is opgelost (F8)', () => {
  const handelAf = (kenmerk: string) =>
    new BijstandBetalen(opslag, () => proef.nu).legBuitenHetSysteemBetaaldVast(UDO, kenmerk, {
      betaaldOp: kalenderdatum('2027-03-20'),
      toelichting: 'Synthetisch',
    });

  it('tot dat is vastgelegd blijft het dossier open; daarna sluit de consulent het', async () => {
    const betaling = betaald('geweigerd');
    await expect(sluit()).rejects.toEqual(new InkomensdossierNietTeSluiten(['betaling niet uitgevoerd']));
    await handelAf(betaling);
    // Een maand na het vastleggen is sluiten een taak.
    expect(await sluiten.inzien(IVO, 'IA-1')).toMatchObject({ openstaand: [], sluitenVanaf: '2027-04-22' });
    expect(await sluit()).toMatchObject({ geslotenOp: SLUITDAG, bewaring: { termijn: { jaren: 10 } } });
    expect(opslag.sluitingen).toMatchObject([{ betaling }]);
    expect(await isGesloten()).toBe(true);
  });
});

describe('vanzelf weer open (ADR-0047)', () => {
  beforeEach(async () => {
    betaald('uitgevoerd', '2027-03-20T08:00:00.000Z');
    await sluit();
  });

  it('bij een nieuw feit; het sluit opnieuw met een eigen rij', async () => {
    proef.nu = '2027-05-10T10:00:00.000Z';
    await proef.leg(VERLAAGD, 4);
    expect(await sluiten.inzien(IVO, 'IA-1')).toMatchObject({
      geslotenOp: null,
      openstaand: ['open taak'],
      bewaring: null,
    });
    expect(await zaken.werkvoorraad(IVO)).toMatchObject([{ id: 'IA-1', vervolgNodig: true }]);
    await proef.vervolgen.handelAf(IVO, 'IA-1', 5, 'Synthetisch');
    expect(await isGesloten()).toBe(false);
    // De termijn telt vanaf de laatste sluiting.
    expect(await sluit()).toMatchObject({
      geslotenOp: proef.nu,
      bewaring: { vroegsteDagVanVernietigen: '2037-05-10' },
    });
    expect(opslag.sluitingen).toMatchObject([{ feit: 4 }, { feit: 5 }]);
  });

  it('als de betaling terugkomt; en na de vervangende betaling is er opnieuw te sluiten', async () => {
    const eerste = betaald('teruggeboekt');
    expect(await sluiten.inzien(IVO, 'IA-1')).toMatchObject({
      geslotenOp: null,
      openstaand: ['betaling niet uitgevoerd'],
    });
    expect(await zaken.werkvoorraad(IVO)).toMatchObject([{ id: 'IA-1', rekeningnummerNodig: true }]);
    const [opdracht] = opslag.betaalopdrachten;
    if (opdracht === undefined) throw new Error('geen opdracht');
    opslag.betaalopdrachten.push({ ...opdracht, kenmerk: 'vervangend', vervangt: eerste });
    betaald('uitgevoerd');
    expect(await sluiten.inzien(IVO, 'IA-1')).toMatchObject({ geslotenOp: null, openstaand: [] });
    await sluit();
    expect(opslag.sluitingen.map((s) => s.betaling)).toEqual([eerste, 'vervangend']);
  });
});

describe('sluiten als taak', () => {
  const nodig = async () => (await zaken.werkvoorraad(IVO)).map((r) => r.sluitenNodig);

  it('een maand na de betaling, als er niets openstaat', async () => {
    betaald('uitgevoerd', '2027-03-20T08:00:00.000Z');
    expect(await sluiten.inzien(IVO, 'IA-1')).toMatchObject({ openstaand: [], sluitenVanaf: '2027-04-20' });
    expect(await nodig()).toEqual([false]);
    proef.nu = '2027-04-19T10:00:00.000Z';
    expect(await nodig()).toEqual([false]);
    proef.nu = '2027-04-20T10:00:00.000Z';
    expect(await nodig()).toEqual([true]);
  });

  it('staat er iets open, dan is dat eerst de taak', async () => {
    betaald('aangenomen');
    proef.nu = '2027-05-10T10:00:00.000Z';
    expect(await nodig()).toEqual([false]);
    expect((await sluiten.inzien(IVO, 'IA-1')).sluitenVanaf).toBeNull();
  });

  it('een taak die later is afgehandeld, telt vanaf die dag', async () => {
    betaald('uitgevoerd', '2027-03-20T08:00:00.000Z');
    proef.nu = '2027-05-10T10:00:00.000Z';
    await proef.leg(VERLAAGD, 4);
    await proef.vervolgen.handelAf(IVO, 'IA-1', 5, 'Synthetisch');
    expect((await sluiten.inzien(IVO, 'IA-1')).sluitenVanaf).toBe('2027-06-10');
  });
});

describe('waar een gesloten dossier te zien is', () => {
  const nummer = () => opslag.aanvragen[0]?.aanvraag.zaaknummer ?? '';
  beforeEach(async () => {
    betaald('uitgevoerd');
    await sluit();
    opslag.audit = [];
  });

  it('niet meer in de werkvoorraad en niet bij de teamleider; de consulent kan het nog openen', async () => {
    expect(await zaken.werkvoorraad(IVO)).toEqual([]);
    expect(await verdelen.teams(TESSA)).toMatchObject([{ id: 'inkomen', aanvragen: [] }]);
    expect(await zaken.inzien(IVO, 'IA-1')).toMatchObject({ geslotenOp: SLUITDAG, sluitenNodig: false });
  });

  it('de consulent en de teamleider zoeken het op met het zaaknummer', async () => {
    const gevonden = { id: 'IA-1', zaaknummer: nummer(), geslotenOp: SLUITDAG, team: 'inkomen', consulent: 'u-ivo' };
    expect(await sluiten.zoek(IVO, nummer())).toEqual(gevonden);
    expect(await sluiten.zoek(TESSA, nummer())).toEqual(gevonden);
    expect(proef.audit()).toEqual([
      ['u-ivo', 'raadplegen', 'inkomensaanvraag', 'IA-1', BEOORDELEN],
      ['u-tessa', 'raadplegen', 'inkomensaanvraag', 'IA-1', VERDELEN],
    ]);
  });

  it('is de consulent weg, dan geeft de teamleider het aan een ander, die er een feit bij kan leggen', async () => {
    opslag.teams[0]?.consulenten.push('u-isa');
    await verdelen.wijsToe(TESSA, 'IA-1', { van: 'u-ivo', naar: 'u-isa', reden: 'uit dienst' });
    expect(await sluiten.zoek(ISA, nummer())).toMatchObject({ consulent: 'u-isa', geslotenOp: SLUITDAG });
  });

  it('een open dossier, een onbekend nummer, of dat van een ander: niet gevonden, met een auditregel', async () => {
    const mis = async (wie: Inkomensmedewerker, zaaknummer: string) =>
      expect(sluiten.zoek(wie, zaaknummer)).rejects.toBeInstanceOf(InkomensaanvraagNietGevonden);
    await mis(ISA, nummer());
    await mis({ ...TESSA, id: 'u-ander' }, nummer());
    await mis({ ...IVO, rollen: ['consulent', 'jeugdconsulent'] }, nummer());
    await mis(IVO, '2099-999999');
    proef.nu = '2027-05-10T10:00:00.000Z';
    opslag.audit = [];
    await proef.leg(VERLAAGD, 4);
    await mis(IVO, nummer());
    expect(proef.audit().slice(1)).toEqual([
      ['u-ivo', 'raadplegen geweigerd', 'inkomensaanvraag', nummer(), BEOORDELEN],
    ]);
  });
});

describe('wie het mag', () => {
  const ROUTES = [
    ['inzien', (wie: Inkomensmedewerker) => sluiten.inzien(wie, 'IA-1')],
    ['sluiten', (wie: Inkomensmedewerker) => sluiten.sluit(wie, 'IA-1')],
  ] as const;

  it.each(ROUTES)('%s: alleen de consulent van nu; een ander krijgt "bestaat niet"', async (_, doe) => {
    betaald('uitgevoerd');
    for (const wie of [ISA, TESSA, { ...IVO, rollen: ['consulent'] }, { ...IVO, rollen: ['inkomensbesluitvormer'] }]) {
      await expect(doe(wie)).rejects.toBeInstanceOf(InkomensaanvraagNietGevonden);
    }
    expect(opslag.sluitingen).toEqual([]);
    expect(proef.audit().map(([, handeling]) => handeling)).toEqual(
      Array.from({ length: 4 }, () => expect.stringMatching(/ geweigerd$/) as string),
    );
  });

  it('na de terugvordering van alles wat Nora terugkreeg is er niets meer open', async () => {
    betaald('uitgevoerd');
    proef.nu = '2027-05-10T10:00:00.000Z';
    await proef.leg(VERLAAGD, 4);
    await proef.leg(TERUG, 5);
    expect(await openstaand()).toEqual(['open taak']);
  });
});
