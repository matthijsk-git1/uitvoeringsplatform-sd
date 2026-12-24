import { beforeEach, describe, expect, it } from 'vitest';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { JEUGDBESLUIT_VELDEN } from '../domain/besluit.js';
import type { Bronantwoord } from '../domain/bevoegdheid.js';
import { Beoordelen } from './beoordelen.js';
import { BESLUIT_VOORBEREIDEN_VELDEN, BesluitVoorbereiden } from './besluit-voorbereiden.js';
import { JeugdbesluitOnvolledig } from './besluitstukken.js';
import { JeugdinvoerGeweigerd, JeugdstandPastNiet } from './eigen-aanvraag.js';
import { GeheugenJeugdwerk, jeugdaanvraag } from './geheugen-jeugdwerk.testhulp.js';
import { toewijzingsberichtenInDeTest } from './geheugen-toewijzing.testhulp.js';
import { GezagBehandelen } from './gezag-behandelen.js';
import {
  JEUGDBESLUIT_IN_DE_LIJST_VELDEN,
  JEUGDBESLUIT_TER_VASTSTELLING_VELDEN,
  Jeugdbesluiten,
} from './jeugdbesluiten.js';
import { GeenJeugdrol, JeugdaanvraagNietGevonden, type Jeugdmedewerker } from './jeugdmedewerker.js';
import { JeugdzakenBehandelen } from './jeugdzaken-behandelen.js';
import type { GetoetsteAanvrager, KinderenToetsen } from './kinderen-toetsen.js';
import { WoonplaatsVastleggen } from './woonplaats-vastleggen.js';

// R-043 en R-047 Van beoordeling tot bekendgemaakt besluit (docs/context/jeugd/regels.md), met de concept-cases V-J10, V-J12, V-J13 en
// V-J14 uit docs/context/jeugd/wacht-op-plan/. Hoe het gezag wordt gevraagd, toetst `ouderroute.test.ts`; hier zegt de test wat
// de bron antwoordt. Synthetische ID's.
const namen = ['vlietdorp', 'heuvelstad'];
const VLIETDORP = parseGemeente('vlietdorp', namen);
const HEUVELSTAD = parseGemeente('heuvelstad', namen);
const wie = (id: string, ...rollen: string[]): Jeugdmedewerker => ({ id, gemeente: VLIETDORP, rollen });
const JASMIJN = wie('u-jasmijn', 'jeugdconsulent');
const JELLE = wie('u-jelle', 'jeugdconsulent');
const JAMILA = wie('u-jamila', 'jeugdbesluitvormer');
const JASMIJN_MET_TWEE_ROLLEN = wie('u-jasmijn', 'jeugdconsulent', 'jeugdbesluitvormer');
const HEUVELSTADSE: Jeugdmedewerker = { id: 'u-hugo', gemeente: HEUVELSTAD, rollen: ['jeugdbesluitvormer'] };
const TARA = wie('u-tara', 'teamleider', 'toetser', 'besluitvormer', 'consulent');

const BEOORDELING = {
  hulpvraag: 'Slaapt slecht MERKWOORD',
  problemen: 'Moe op school MERKWOORD',
  nodigeHulp: 'Twee uur per week MERKWOORD',
  eigenMogelijkheden: 'Oma past op MERKWOORD',
  andereWet: 'Nee MERKWOORD',
  betrokkenheidKind: 'Gesproken op school MERKWOORD',
  verantwoordelijke: 'jeugdprofessional',
};
const CONCEPT = {
  aanbieder: 'aanbieder-a',
  motivering: 'Omdat Kai hulp nodig heeft MERKWOORD',
  ingangsdatum: '2027-04-01',
  einddatum: '2027-09-30',
  omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
};
const LEEG = { ...CONCEPT, aanbieder: '', motivering: '', omvang: {} };

let opslag: GeheugenJeugdwerk;
let nu: string;
let zaken: JeugdzakenBehandelen;
let gezag: GezagBehandelen;
let beoordelen: Beoordelen;
let woonplaats: WoonplaatsVastleggen;
let voorbereiden: BesluitVoorbereiden;
let besluiten: Jeugdbesluiten;
/** Wat de bron nu zegt; en wat er gebeurt terwijl ze nadenkt. */
let bron: { antwoord: Bronantwoord; uitkomst: GetoetsteAanvrager['bevoegdheid']['uitkomst'] };
let terwijlDeBronNadenkt: () => Promise<unknown>;
let gevraagd: number;

beforeEach(async () => {
  opslag = new GeheugenJeugdwerk();
  nu = '2027-03-15T10:00:00.000Z';
  bron = { antwoord: 'eenhoofdig ouderlijk gezag', uitkomst: 'bevoegd' };
  terwijlDeBronNadenkt = async () => undefined;
  gevraagd = 0;
  const klok = () => nu;
  const toets: Pick<KinderenToetsen, 'vanDeAanvrager'> = {
    vanDeAanvrager: async (_gemeente, aanvraag, handeling, tijdstip) => {
      gevraagd += 1;
      const { antwoord, uitkomst } = bron;
      await terwijlDeBronNadenkt();
      const andereOuderNodig = antwoord === 'gezamenlijk ouderlijk gezag';
      return {
        bevoegdheid: { regel: 'R-039', uitkomst, andereOuderNodig },
        legVast: (o) =>
          o.voegVaststellingToe({
            id: `JV-${gevraagd}`,
            ouder: 'p-ouder',
            jeugdige: 'p-kind',
            aanvraag,
            handeling,
            bron: 'test',
            antwoord,
            inOnderzoek: false,
            uitkomst,
            tijdstip,
          }),
      };
    },
  };
  zaken = new JeugdzakenBehandelen(opslag, klok);
  gezag = new GezagBehandelen(opslag, klok);
  beoordelen = new Beoordelen(opslag, klok);
  woonplaats = new WoonplaatsVastleggen(opslag, klok);
  const berichten = toewijzingsberichtenInDeTest();
  voorbereiden = new BesluitVoorbereiden(opslag, berichten, klok);
  besluiten = new Jeugdbesluiten(opslag, toets, berichten, klok, () => 'bericht-1');
  opslag.personen = {
    'p-kind': { voornamen: 'Kai', achternaam: 'Synthetisch', geboortedatum: '2016-05-01' },
    'p-ouder': { voornamen: 'Olga', achternaam: 'Synthetisch', geboortedatum: '1990-01-01' },
  };
  const instemmingPortaalOp = '2027-02-08T09:15:00.000Z';
  opslag.aanvragen = [
    { gemeente: 'vlietdorp', aanvraag: jeugdaanvraag('JA-1', { instemmingPortaalOp }) },
    { gemeente: 'vlietdorp', aanvraag: jeugdaanvraag('JA-2', { datumVanOntvangst: kalenderdatum('2027-02-01') }) },
  ];
  for (const aanvraag of ['JA-1', 'JA-2']) {
    opslag.toewijzingen.push({
      aanvraag,
      nummer: 1,
      consulent: 'u-jasmijn',
      door: 'u-joost',
      reden: null,
      toelichting: null,
      tijdstip: '2027-02-09T09:00:00.000Z',
    } as never);
    await zaken.pakOp(JASMIJN, aanvraag);
  }
  opslag.audit = [];
});

async function aangeboden(id = 'JA-1'): Promise<void> {
  await beoordelen.slaOp(JASMIJN, id, 0, BEOORDELING);
  await woonplaats.legVast(JASMIJN, id, { uitkomst: 'in deze gemeente', grond: 'woonadres' });
  await voorbereiden.slaOp(JASMIJN, id, 0, CONCEPT);
  await voorbereiden.biedAan(JASMIJN, id, 1);
  opslag.audit = [];
}
const audit = () => opslag.audit.map(({ regel: r }) => [r.actor, r.handeling, r.objecttype, r.objectId, r.doel]);
const NEMEN = 'jeugdbesluit nemen';
const redenVan = (fout: unknown) => (fout instanceof Error && 'reden' in fout ? fout.reden : fout);
const stelVast = (door = JAMILA, versie = 1, id = 'JA-1', beoordelingsversie = 1) =>
  besluiten.stelVast(door, id, { versie, beoordelingsversie });
const weigering = (werk: Promise<unknown>) =>
  werk.then(
    () => 'geslaagd',
    (fout: unknown) => redenVan(fout),
  );

describe('het concept', () => {
  it('begint leeg, noemt wat ontbreekt en wordt per keer opslaan een versie', async () => {
    const leeg = await voorbereiden.inzien(JASMIJN, 'JA-1');
    expect(Object.keys(leeg).sort()).toEqual([...BESLUIT_VOORBEREIDEN_VELDEN].sort());
    expect(leeg).toMatchObject({
      stand: 'geen concept',
      versie: 0,
      opgeslagenOp: null,
      aanbieders: [{ id: 'aanbieder-a' }],
      ontbreekt: ['aanbieder', 'ingangsdatum', 'einddatum', 'omvang', 'motivering'],
      woonplaatsHoudtTegen: 'woonplaats niet vastgelegd',
      besluit: null,
    });
    expect(await voorbereiden.slaOp(JASMIJN, 'JA-1', 0, LEEG)).toMatchObject({
      stand: 'concept',
      versie: 1,
      ontbreekt: ['aanbieder', 'omvang', 'motivering'],
    });
    expect(await voorbereiden.slaOp(JASMIJN, 'JA-1', 1, CONCEPT)).toMatchObject({ versie: 2, ontbreekt: [] });
    expect(audit()).toEqual([
      ['u-jasmijn', 'raadplegen', 'jeugdbesluit', 'JA-1', 'jeugdhulp beoordelen'],
      ['u-jasmijn', 'opslaan', 'jeugdbesluit', 'JA-1', 'jeugdhulp beoordelen'],
      ['u-jasmijn', 'opslaan', 'jeugdbesluit', 'JA-1', 'jeugdhulp beoordelen'],
    ]);
    expect(JSON.stringify(opslag.audit)).not.toContain('MERKWOORD');
  });

  it('een ander scherm sloeg intussen op, of de invoer klopt niet: niets veranderd', async () => {
    await voorbereiden.slaOp(JASMIJN, 'JA-1', 0, CONCEPT);
    expect(await weigering(voorbereiden.slaOp(JASMIJN, 'JA-1', 0, LEEG))).toBe('concept veranderd');
    expect(await weigering(voorbereiden.biedAan(JASMIJN, 'JA-1', 0))).toBe('concept veranderd');
    const fout = { ...CONCEPT, aanbieder: 'aanbieder-b' };
    await expect(voorbereiden.slaOp(JASMIJN, 'JA-1', 1, fout)).rejects.toBeInstanceOf(JeugdinvoerGeweigerd);
    expect(opslag.concepten).toHaveLength(1);
  });

  it.each([
    ['een andere consulent', JELLE],
    ['de jeugdbesluitvormer', JAMILA],
    ['een medewerker met alleen Wmo-rollen', TARA],
    ['een andere gemeente', { ...JASMIJN, gemeente: HEUVELSTAD }],
  ])('voor %s bestaat het niet', async (_wie, medewerker) => {
    for (const werk of [
      () => voorbereiden.inzien(medewerker, 'JA-1'),
      () => voorbereiden.slaOp(medewerker, 'JA-1', 0, CONCEPT),
      () => voorbereiden.biedAan(medewerker, 'JA-1', 0),
      () => voorbereiden.sluitTaakAf(medewerker, 'JA-1', 'bevoegdheid veranderd'),
      () => woonplaats.legVast(medewerker, 'JA-1', { uitkomst: 'in deze gemeente', grond: 'woonadres' }),
    ]) {
      await expect(werk()).rejects.toBeInstanceOf(JeugdaanvraagNietGevonden);
    }
    expect(opslag.audit.map(({ regel }) => regel.handeling)).toEqual([
      'raadplegen geweigerd',
      'opslaan geweigerd',
      'aanbieden geweigerd',
      'taak afhandelen geweigerd',
      'woonplaats vastleggen geweigerd',
    ]);
    expect([opslag.concepten, opslag.woonplaatsen]).toEqual([[], []]);
  });
});

describe('aanbieden', () => {
  it('een nieuwe beoordeling bij hetzelfde concept, opnieuw aangeboden: eerst lezen, dan pas vaststellen', async () => {
    await aangeboden();
    const gezien = await besluiten.inzien(JAMILA, 'JA-1');
    expect(gezien).toMatchObject({ versie: 1, beoordelingsversie: 1 });
    await beoordelen.slaOp(JASMIJN, 'JA-1', 1, { ...BEOORDELING, andereWet: 'Toch wel MERKWOORD' });
    await voorbereiden.biedAan(JASMIJN, 'JA-1', 1);
    opslag.audit = [];

    expect(await weigering(besluiten.stelVast(JAMILA, 'JA-1', gezien))).toBe('beoordeling veranderd');
    expect(opslag.besluiten).toEqual([]);
    expect(audit()).toEqual([['u-jamila', 'vaststellen en bekendmaken geweigerd', 'jeugdbesluit', 'JA-1', NEMEN]]);

    const opnieuw = await besluiten.inzien(JAMILA, 'JA-1');
    expect(opnieuw).toMatchObject({
      versie: 1,
      beoordelingsversie: 2,
      beoordeling: { andereWet: 'Toch wel MERKWOORD' },
    });
    await expect(besluiten.stelVast(JAMILA, 'JA-1', opnieuw)).resolves.toMatchObject({ id: 'JA-1' });
  });

  it('V-J12: het antwoord noemt precies wat er in de beoordeling ontbreekt', async () => {
    await beoordelen.slaOp(JASMIJN, 'JA-1', 0, { ...BEOORDELING, betrokkenheidKind: '' });
    await woonplaats.legVast(JASMIJN, 'JA-1', { uitkomst: 'in deze gemeente', grond: 'woonadres' });
    await voorbereiden.slaOp(JASMIJN, 'JA-1', 0, CONCEPT);
    await expect(voorbereiden.biedAan(JASMIJN, 'JA-1', 1)).rejects.toEqual(
      new JeugdbesluitOnvolledig(['betrokkenheid van het kind']),
    );
    await beoordelen.slaOp(JASMIJN, 'JA-1', 1, BEOORDELING);
    expect((await voorbereiden.biedAan(JASMIJN, 'JA-1', 1)).stand).toBe('wacht op vaststellen');
    expect(opslag.aanbiedingen).toMatchObject([{ concept: 1, beoordeling: 2 }]);
  });

  it('R-047: pas als vaststaat dat het kind zijn woonplaats in deze gemeente heeft; de laatste vastlegging telt', async () => {
    await beoordelen.slaOp(JASMIJN, 'JA-1', 0, BEOORDELING);
    await voorbereiden.slaOp(JASMIJN, 'JA-1', 0, CONCEPT);
    expect(await weigering(voorbereiden.biedAan(JASMIJN, 'JA-1', 1))).toBe('woonplaats niet vastgelegd');
    const ergensAnders = { uitkomst: 'in een andere gemeente', grond: 'woonadres voor het verblijf' };
    await woonplaats.legVast(JASMIJN, 'JA-1', ergensAnders);
    expect(await weigering(voorbereiden.biedAan(JASMIJN, 'JA-1', 1))).toBe('woonplaats in een andere gemeente');
    expect((await zaken.inzien(JASMIJN, 'JA-1')).woonplaats).toEqual({
      houdtTegen: 'woonplaats in een andere gemeente',
      vastgelegd: { ...ergensAnders, vastgelegdOp: nu },
    });
    await woonplaats.legVast(JASMIJN, 'JA-1', { uitkomst: 'in deze gemeente', grond: 'woonadres' });
    expect((await voorbereiden.biedAan(JASMIJN, 'JA-1', 1)).stand).toBe('wacht op vaststellen');
  });

  it('twee keer aanbieden kan niet, en een nieuwe versie van het concept of de beoordeling trekt het in', async () => {
    await aangeboden();
    expect(await weigering(voorbereiden.biedAan(JASMIJN, 'JA-1', 1))).toBe('al aangeboden');
    expect(await besluiten.lijst(JAMILA)).toHaveLength(1);

    await beoordelen.slaOp(JASMIJN, 'JA-1', 1, { ...BEOORDELING, andereWet: 'Toch wel MERKWOORD' });
    expect(await besluiten.lijst(JAMILA)).toEqual([]);
    expect(await weigering(stelVast())).toBe('concept veranderd');
    await voorbereiden.biedAan(JASMIJN, 'JA-1', 1);

    await voorbereiden.slaOp(JASMIJN, 'JA-1', 1, CONCEPT);
    expect(await weigering(stelVast())).toBe('concept veranderd');
    expect(opslag.besluiten).toEqual([]);
  });
});

describe('wat de jeugdbesluitvormer ziet', () => {
  it('de lijst: wat wacht, het eerst te besluiten bovenaan, zonder inhoud; een auditregel per aanvraag', async () => {
    await aangeboden('JA-1');
    await aangeboden('JA-2');
    const lijst = await besluiten.lijst(JAMILA);
    expect(lijst.map((r) => r.id)).toEqual(['JA-2', 'JA-1']);
    expect(Object.keys(lijst[0] ?? {})).toEqual(JEUGDBESLUIT_IN_DE_LIJST_VELDEN);
    expect(audit()).toEqual([
      ['u-jamila', 'raadplegen', 'jeugdbesluit', 'JA-2', NEMEN],
      ['u-jamila', 'raadplegen', 'jeugdbesluit', 'JA-1', NEMEN],
    ]);
  });

  it('één besluit: het concept, de beoordeling en het gezag, zonder de hulpvraag van de ouder en zonder documenten', async () => {
    await aangeboden();
    const besluit = await besluiten.inzien(JAMILA, 'JA-1');
    expect(Object.keys(besluit).sort()).toEqual([...JEUGDBESLUIT_TER_VASTSTELLING_VELDEN].sort());
    expect(besluit).toMatchObject({
      versie: 1,
      concept: { ...CONCEPT, aanbieder: 'Aanbieder A (synthetisch)' },
      beoordeling: BEOORDELING,
      kind: { naam: 'Kai Synthetisch', leeftijd: 10 },
      woonplaats: { houdtTegen: null },
      houdtTegen: null,
    });
    // Niet meer over het kind dan hij nodig heeft.
    expect(Object.keys(besluit.kind)).toEqual(['naam', 'leeftijd']);
    expect(gevraagd).toBe(0);
  });

  it('V-J21: voor wie de rol niet heeft, of wat niet is aangeboden, bestaat het niet', async () => {
    await expect(besluiten.inzien(JAMILA, 'JA-1')).rejects.toBeInstanceOf(JeugdaanvraagNietGevonden);
    await aangeboden();
    for (const medewerker of [JASMIJN, TARA, HEUVELSTADSE]) {
      await expect(besluiten.inzien(medewerker, 'JA-1')).rejects.toBeInstanceOf(JeugdaanvraagNietGevonden);
      await expect(stelVast(medewerker)).rejects.toBeInstanceOf(JeugdaanvraagNietGevonden);
    }
    for (const medewerker of [JASMIJN, TARA]) {
      await expect(besluiten.lijst(medewerker)).rejects.toBeInstanceOf(GeenJeugdrol);
    }
    expect(await besluiten.lijst(HEUVELSTADSE)).toEqual([]);
    expect(opslag.audit.map(({ regel }) => regel.handeling)).toEqual(
      [1, 2, 3].flatMap(() => ['raadplegen geweigerd', 'vaststellen en bekendmaken geweigerd']),
    );
    expect(gevraagd).toBe(0);
  });
});

describe('vaststellen en bekendmaken', () => {
  it('V-J14: het besluit, het bericht, de vaststelling van het gezag en één auditregel, en de zaak blijft open', async () => {
    await aangeboden();
    expect(await stelVast()).toEqual({ id: 'JA-1', dagtekening: '2027-03-15', bezwaarTot: '2027-04-26' });

    const besluit = opslag.besluiten[0]?.besluit;
    expect(Object.keys(besluit ?? {}).sort()).toEqual([...JEUGDBESLUIT_VELDEN].sort());
    expect(besluit?.besluit).toBe(
      'Op uw aanvraag van 8 februari 2027 kennen wij ambulante jeugdhulp toe voor Kai Synthetisch, in natura: ' +
        '2 uur per week, van 1 april 2027 tot en met 30 september 2027, door Aanbieder A (synthetisch).',
    );
    expect(opslag.besluiten).toMatchObject([{ aanvraag: 'JA-1', concept: 1, actor: 'u-jamila', bekendgemaaktOp: nu }]);
    expect(opslag.berichten).toEqual([
      { id: 'bericht-1', aanvraag: 'JA-1', persoon: 'p-ouder', soort: 'besluit', inhoud: besluit, toegankelijkOp: nu },
    ]);
    expect(opslag.vaststellingen).toMatchObject([{ aanvraag: 'JA-1', handeling: 'vaststellen', uitkomst: 'bevoegd' }]);
    // De toewijzing aan de aanbieder die erbij hoort, toetst `toewijzingroute.test.ts`.
    expect(audit()).toEqual([
      ['u-jamila', 'vaststellen en bekendmaken', 'jeugdbesluit', 'JA-1', NEMEN],
      ['ketenverzender', 'toewijzen', 'jeugdtoewijzing', 'id-2', 'jeugdhulp laten leveren'],
    ]);
    expect(JSON.stringify(opslag.audit)).not.toContain('MERKWOORD');

    expect(await besluiten.lijst(JAMILA)).toEqual([]);
    expect(await zaken.inzien(JASMIJN, 'JA-1')).toMatchObject({
      stand: 'in behandeling',
      besluit: 'bekendgemaakt',
      taken: [],
    });
    expect((await voorbereiden.inzien(JASMIJN, 'JA-1')).besluit).toEqual(besluit);
    // Bekendgemaakt staat onderaan, ook al ontving de gemeente het eerder.
    expect((await zaken.werkvoorraad(JASMIJN)).map((r) => r.id)).toEqual(['JA-2', 'JA-1']);
  });

  it('na het besluit verandert niemand nog iets, en een tweede besluit bestaat niet', async () => {
    await aangeboden();
    await stelVast();
    const na = 'al bekendgemaakt';
    expect(await weigering(stelVast())).toBe(na);
    expect(await weigering(voorbereiden.slaOp(JASMIJN, 'JA-1', 1, CONCEPT))).toBe(na);
    expect(await weigering(voorbereiden.biedAan(JASMIJN, 'JA-1', 1))).toBe(na);
    expect(await weigering(beoordelen.slaOp(JASMIJN, 'JA-1', 1, BEOORDELING))).toBe(na);
    const elders = { uitkomst: 'in een andere gemeente', grond: 'woonadres' };
    expect(await weigering(woonplaats.legVast(JASMIJN, 'JA-1', elders))).toBe(na);
    expect([opslag.besluiten.length, opslag.berichten.length]).toEqual([1, 1]);
  });

  it('V-J13: wie voorbereidde, stelt niet vast, en de bron wordt daarvoor niet gevraagd; Jamila kan het wel', async () => {
    await aangeboden();
    expect((await besluiten.inzien(JASMIJN_MET_TWEE_ROLLEN, 'JA-1')).houdtTegen).toBe('eigen zaak');
    opslag.audit = [];
    expect(await weigering(stelVast(JASMIJN_MET_TWEE_ROLLEN))).toBe('eigen zaak');
    expect(audit()).toEqual([['u-jasmijn', 'vaststellen en bekendmaken geweigerd', 'jeugdbesluit', 'JA-1', NEMEN]]);
    expect(gevraagd).toBe(0);
    await expect(stelVast()).resolves.toMatchObject({ id: 'JA-1' });
  });

  it('V-J10: bij gezamenlijk gezag telt de laatste uitkomst over de andere ouder', async () => {
    bron = { antwoord: 'gezamenlijk ouderlijk gezag', uitkomst: 'bevoegd' };
    await aangeboden();
    expect(await weigering(stelVast())).toBe('andere ouder niet vastgelegd');
    const leg = (uitkomst: string) =>
      gezag.legAndereOuderVast(JASMIJN, 'JA-1', { uitkomst, dag: '2027-03-12', manier: 'telefoon' });
    await leg('geen bezwaar gebleken');
    await leg('bezwaar');
    expect(await weigering(stelVast())).toBe('bezwaar van de andere ouder');
    expect([opslag.besluiten, opslag.berichten]).toEqual([[], []]);

    await leg('geen bezwaar gebleken');
    await expect(stelVast()).resolves.toMatchObject({ id: 'JA-1' });
    // Het besluit ging alleen naar de aanvrager: de consulent beoordeelt of het ook naar de andere ouder moet.
    const taak = 'bekendmaking aan de andere ouder';
    opslag.gezag['p-ouder p-kind'] = { antwoord: 'gezamenlijk ouderlijk gezag', inOnderzoek: false, op: nu };
    expect((await zaken.inzien(JASMIJN, 'JA-1')).taken).toEqual([taak]);
    nu = '2027-03-16T10:00:00.000Z';
    expect(await voorbereiden.sluitTaakAf(JASMIJN, 'JA-1', taak)).toEqual({ id: 'JA-1', taak });
    expect((await zaken.inzien(JASMIJN, 'JA-1')).taken).toEqual([]);
    expect(await weigering(voorbereiden.sluitTaakAf(JASMIJN, 'JA-1', taak))).toBe('taak staat niet open');
    expect(await weigering(voorbereiden.sluitTaakAf(JASMIJN, 'JA-1', 'andere ouder'))).toBe('onbekende taak');
  });

  it.each([
    ['niet bevoegd', 'aanvrager niet bevoegd', ['bevoegdheid veranderd']],
    ['niet ondersteund', 'kind twaalf geworden', []],
    ['bron niet bereikbaar', 'gezagsbron niet bereikbaar', []],
  ] as const)(
    'zegt de toets "%s", dan is er geen besluit maar wel een vaststelling',
    async (uitkomst, reden, taken) => {
      await aangeboden();
      bron = { antwoord: 'eenhoofdig ouderlijk gezag', uitkomst };
      expect(await weigering(stelVast())).toBe(reden);
      expect([opslag.besluiten, opslag.berichten]).toEqual([[], []]);
      expect(opslag.vaststellingen).toMatchObject([{ handeling: 'vaststellen', uitkomst }]);
      expect(audit()).toEqual([['u-jamila', 'vaststellen en bekendmaken geweigerd', 'jeugdbesluit', 'JA-1', NEMEN]]);
      expect((await zaken.inzien(JASMIJN, 'JA-1')).taken).toEqual(taken);
    },
  );

  it('zonder instemming met het portaal of zonder mandaat: geweigerd zonder de bron te vragen', async () => {
    await aangeboden('JA-2');
    expect(await weigering(stelVast(JAMILA, 1, 'JA-2'))).toBe('bekendmaken per post is nog niet mogelijk');
    await aangeboden('JA-1');
    opslag.ondertekening = { functie: 'teammanager', mandaatbesluit: null };
    expect(await weigering(stelVast())).toBe('gemeente niet ingesteld');
    expect(gevraagd).toBe(0);
  });

  it.each([
    [
      'een blokkade',
      () => gezag.blokkeer(JASMIJN, 'JA-1', { reden: 'uitspraak nog niet in de bron' }),
      'aanvrager niet bevoegd',
    ],
    ['een nieuw concept', () => voorbereiden.slaOp(JASMIJN, 'JA-1', 1, LEEG), 'concept veranderd'],
    [
      'een andere woonplaats',
      () => woonplaats.legVast(JASMIJN, 'JA-1', { uitkomst: 'in een andere gemeente', grond: 'woonadres' }),
      'woonplaats in een andere gemeente',
    ],
    ['een besluit van een ander', () => stelVast({ ...JAMILA, id: 'u-ander' }), 'al bekendgemaakt'],
  ])('%s terwijl de bron nadenkt, telt mee', async (_wat, tussendoor, reden) => {
    await aangeboden();
    terwijlDeBronNadenkt = async () => {
      terwijlDeBronNadenkt = async () => undefined;
      await tussendoor();
    };
    const voor = opslag.besluiten.length;
    expect(await weigering(stelVast())).toBe(reden);
    expect(opslag.besluiten.length - voor).toBe(reden === 'al bekendgemaakt' ? 1 : 0);
  });

  it('een lock die te lang wacht: niets veranderd, wel een auditregel', async () => {
    await aangeboden();
    terwijlDeBronNadenkt = async () => void (opslag.bezet = true);
    await expect(stelVast()).rejects.toBeInstanceOf(MeldingBezet);
    expect(opslag.besluiten).toEqual([]);
    expect(opslag.audit.map(({ regel }) => regel.handeling)).toEqual(['vaststellen en bekendmaken bezet']);
  });

  it('een fout in de opslag van het bericht: geen half besluit', async () => {
    await aangeboden();
    opslag.berichten = Object.assign([], {
      push: () => {
        throw new Error('synthetische fout');
      },
    });
    await expect(stelVast()).rejects.toThrow('synthetische fout');
    expect(opslag.besluiten).toEqual([]);
  });
});

it('weigeringen zijn herkenbare fouten', () => {
  expect(new JeugdbesluitOnvolledig(['omvang'])).toBeInstanceOf(JeugdinvoerGeweigerd);
  expect(redenVan(new JeugdstandPastNiet('al aangeboden'))).toBe('al aangeboden');
});
