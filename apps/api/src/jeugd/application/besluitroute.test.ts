import { beforeEach, describe, expect, it } from 'vitest';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { JEUGDBESLUIT_VELDEN } from '../domain/besluit.js';
import type { Bronantwoord } from '../domain/bevoegdheid.js';
import { Beoordelen } from './beoordelen.js';
import { BesluitPerPost, BRIEF_VELDEN } from './besluit-per-post.js';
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
let perPost: BesluitPerPost;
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
        legVast: (o, onderDeLock = uitkomst) =>
          o.voegVaststellingToe({
            id: `JV-${gevraagd}`,
            ouder: 'p-ouder',
            jeugdige: 'p-kind',
            aanvraag,
            handeling,
            bron: 'test',
            antwoord,
            inOnderzoek: false,
            uitkomst: onderDeLock,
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
  besluiten = new Jeugdbesluiten(opslag, toets, berichten, klok, () => 'bericht-1', 'proefversie');
  perPost = new BesluitPerPost(opslag, toets, berichten, klok);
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
    expect(Object.keys(leeg).sort()).toEqual([...BESLUIT_VOORBEREIDEN_VELDEN, 'zaakkop'].sort());
    expect(leeg).toMatchObject({
      datumVanOntvangst: '2027-02-08',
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

describe('R-043: terugsturen, met een reden (AUD-066)', () => {
  const REDEN = 'Leg uit waarom twee uur genoeg is MERKWOORD';
  const stuurTerug = (door = JAMILA, reden = REDEN, versie = 1, beoordelingsversie = 1, id = 'JA-1') =>
    besluiten.stuurTerug(door, id, { versie, beoordelingsversie }, reden);

  it('GC-232: de reden komt bij de consulent, met een taak tot er opnieuw is aangeboden', async () => {
    await aangeboden();

    // 1.
    await expect(stuurTerug()).resolves.toEqual({ id: 'JA-1' });
    expect(audit()).toEqual([['u-jamila', 'terugsturen', 'jeugdbesluit', 'JA-1', NEMEN]]);
    expect(JSON.stringify(opslag.audit)).not.toContain('MERKWOORD');
    expect(await besluiten.lijst(JAMILA)).toEqual([]);
    expect([opslag.besluiten, opslag.berichten, gevraagd]).toEqual([[], [], 0]);
    expect(await weigering(stelVast())).toBe('teruggestuurd');

    // 2.
    expect(await voorbereiden.inzien(JASMIJN, 'JA-1')).toMatchObject({
      stand: 'teruggestuurd',
      teruggestuurd: { reden: REDEN, tijdstip: nu },
    });
    expect((await zaken.inzien(JASMIJN, 'JA-1')).taken).toEqual(['besluit teruggestuurd']);
    expect(await zaken.werkvoorraad(JASMIJN)).toContainEqual(
      expect.objectContaining({ id: 'JA-1', besluit: 'teruggestuurd', taken: ['besluit teruggestuurd'] }),
    );

    // 3. Opslaan is nog geen antwoord: de taak en de reden blijven tot er opnieuw is aangeboden.
    expect(await voorbereiden.slaOp(JASMIJN, 'JA-1', 1, { ...CONCEPT, motivering: 'Uitgelegd' })).toMatchObject({
      stand: 'concept',
      versie: 2,
      teruggestuurd: { reden: REDEN },
    });
    expect((await zaken.inzien(JASMIJN, 'JA-1')).taken).toEqual(['besluit teruggestuurd']);
    expect(await voorbereiden.biedAan(JASMIJN, 'JA-1', 2)).toMatchObject({
      stand: 'wacht op vaststellen',
      teruggestuurd: null,
    });
    expect((await zaken.inzien(JASMIJN, 'JA-1')).taken).toEqual([]);
    await expect(stelVast(JAMILA, 2)).resolves.toMatchObject({ id: 'JA-1' });
  });

  it('zonder iets te wijzigen opnieuw aanbieden is een nieuwe versie, en een nieuwe beoordeling telt ook', async () => {
    await aangeboden();
    await stuurTerug();
    expect(await voorbereiden.biedAan(JASMIJN, 'JA-1', 1)).toMatchObject({ stand: 'wacht op vaststellen', versie: 2 });
    await stuurTerug(JAMILA, REDEN, 2);
    await beoordelen.slaOp(JASMIJN, 'JA-1', 1, { ...BEOORDELING, andereWet: 'Toch wel MERKWOORD' });
    expect(await voorbereiden.inzien(JASMIJN, 'JA-1')).toMatchObject({
      stand: 'concept',
      teruggestuurd: { reden: REDEN },
    });
    expect((await zaken.inzien(JASMIJN, 'JA-1')).taken).toEqual(['besluit teruggestuurd']);
    expect(await voorbereiden.biedAan(JASMIJN, 'JA-1', 2)).toMatchObject({ stand: 'wacht op vaststellen', versie: 2 });
    expect(opslag.terugsturingen).toHaveLength(2);
  });

  it('daarna wijzigt de gemeente de ondertekening: het blijft teruggestuurd, met één taak', async () => {
    await aangeboden();
    await stuurTerug();
    opslag.ondertekening = { functie: 'afdelingshoofd Jeugd', mandaatbesluit: 'Mandaatbesluit 2027 (synthetisch)' };
    expect(await voorbereiden.inzien(JASMIJN, 'JA-1')).toMatchObject({
      stand: 'teruggestuurd',
      inrichtingVeranderd: false,
    });
    await voorbereiden.slaOp(JASMIJN, 'JA-1', 1, CONCEPT);
    expect((await zaken.inzien(JASMIJN, 'JA-1')).taken).toEqual(['besluit teruggestuurd']);
  });

  it.each([
    ['zonder reden', () => stuurTerug(JAMILA, ' \n '), 'reden ontbreekt'],
    ['met een te lange reden', () => stuurTerug(JAMILA, 'x'.repeat(2001)), 'reden te lang'],
    ['de eigen zaak', () => stuurTerug(JASMIJN_MET_TWEE_ROLLEN), 'eigen zaak'],
    ['een andere versie van het concept dan hij zag', () => stuurTerug(JAMILA, REDEN, 2), 'concept veranderd'],
    ['een andere beoordeling dan hij zag', () => stuurTerug(JAMILA, REDEN, 1, 2), 'beoordeling veranderd'],
  ])('%s: geweigerd, met een auditregel en zonder gevolgen', async (_wat, doe, reden) => {
    await aangeboden();
    expect(await weigering(doe())).toBe(reden);
    expect(opslag.audit.map(({ regel }) => regel.handeling)).toEqual(['terugsturen geweigerd']);
    expect(opslag.terugsturingen).toEqual([]);
    expect(await besluiten.lijst(JAMILA)).toHaveLength(1);
  });

  it('twee keer terugsturen kan niet, en na het vaststellen ook niet', async () => {
    await aangeboden();
    await stuurTerug();
    expect(await weigering(stuurTerug())).toBe('teruggestuurd');
    await voorbereiden.biedAan(JASMIJN, 'JA-1', 1);
    await stelVast(JAMILA, 2);
    expect(await weigering(stuurTerug(JAMILA, REDEN, 2))).toBe('al bekendgemaakt');
    expect(opslag.terugsturingen).toHaveLength(1);
  });

  it.each([
    ['de consulent', JASMIJN],
    ['een medewerker met alleen Wmo-rollen', TARA],
    ['een andere gemeente', HEUVELSTADSE],
  ])('voor %s bestaat het niet', async (_wie, medewerker) => {
    await aangeboden();
    await expect(stuurTerug(medewerker)).rejects.toBeInstanceOf(JeugdaanvraagNietGevonden);
    expect(opslag.audit.map(({ regel }) => regel.handeling)).toEqual(['terugsturen geweigerd']);
    expect(opslag.terugsturingen).toEqual([]);
  });

  it('is de aanvraag bezet, dan een auditregel en geen gevolg', async () => {
    await aangeboden();
    opslag.bezet = true;
    await expect(stuurTerug()).rejects.toBeInstanceOf(MeldingBezet);
    expect(opslag.audit.map(({ regel }) => regel.handeling)).toEqual(['terugsturen bezet']);
  });
});

describe('R-043: een andere ondertekening laat de aanbieding vervallen', () => {
  const NIEUW = { functie: 'afdelingshoofd Jeugd', mandaatbesluit: 'Mandaatbesluit 2027 (synthetisch)' };

  it('GC-214: vaststellen geweigerd zonder gevolgen, een taak voor de consulent, en na opnieuw aanbieden de nieuwe ondertekening', async () => {
    await aangeboden();
    opslag.ondertekening = NIEUW;

    // 1.
    expect(await weigering(stelVast())).toBe('inrichting veranderd');
    expect([opslag.besluiten, opslag.berichten]).toEqual([[], []]);
    expect(audit()).toEqual([['u-jamila', 'vaststellen en bekendmaken geweigerd', 'jeugdbesluit', 'JA-1', NEMEN]]);
    expect(await besluiten.lijst(JAMILA)).toEqual([]);

    // 2.
    expect(await voorbereiden.inzien(JASMIJN, 'JA-1')).toMatchObject({ stand: 'concept', inrichtingVeranderd: true });
    expect((await zaken.inzien(JASMIJN, 'JA-1')).taken).toEqual(['besluit opnieuw aanbieden']);

    // 3. Een versie wordt hoogstens één keer aangeboden, dus dezelfde inhoud is een nieuwe versie.
    expect(await voorbereiden.biedAan(JASMIJN, 'JA-1', 1)).toMatchObject({
      stand: 'wacht op vaststellen',
      inrichtingVeranderd: false,
      versie: 2,
      motivering: CONCEPT.motivering,
    });
    expect((await zaken.inzien(JASMIJN, 'JA-1')).taken).toEqual([]);
    expect(await weigering(stelVast())).toBe('concept veranderd');
    await expect(stelVast(JAMILA, 2)).resolves.toMatchObject({ id: 'JA-1' });
    const besluit = JSON.stringify(opslag.besluiten);
    expect(besluit).toContain('afdelingshoofd Jeugd');
    expect(besluit).toContain('Mandaatbesluit 2027 (synthetisch)');

    // Een bekendgemaakt besluit verandert niet meer mee.
    opslag.ondertekening = { ...NIEUW, functie: 'teammanager' };
    expect(await voorbereiden.inzien(JASMIJN, 'JA-1')).toMatchObject({
      stand: 'bekendgemaakt',
      inrichtingVeranderd: false,
    });
  });

  it('teruggezet zonder opnieuw aan te bieden: de aanbieding geldt weer', async () => {
    const eerst = opslag.ondertekening;
    await aangeboden();
    opslag.ondertekening = NIEUW;
    opslag.ondertekening = { ...eerst };
    await expect(stelVast()).resolves.toMatchObject({ id: 'JA-1' });
  });

  it('een aanbieding van vóór migratie 0066 volgt de ondertekening van nu, zoals toen', async () => {
    await aangeboden();
    opslag.aanbiedingen = opslag.aanbiedingen.map((a) => ({ ...a, ondertekening: null }));
    opslag.ondertekening = NIEUW;
    await expect(stelVast()).resolves.toMatchObject({ id: 'JA-1' });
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
      kanaal: 'portaal',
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
    // AUD-073: de versie van het programma en de rol staan bij het besluit, niet in de tekst.
    expect(opslag.besluiten).toMatchObject([{ programmaversie: 'proefversie', rol: 'jeugdbesluitvormer' }]);
    expect(JSON.stringify(besluit)).not.toMatch(/proefversie|jeugdbesluitvormer/);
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
      // Na het bekendmaken loopt er geen beslistermijn meer (R-038).
      termijn: null,
      taken: [],
    });
    expect((await voorbereiden.inzien(JASMIJN, 'JA-1')).besluit).toEqual(besluit);
    // Bekendgemaakt staat onderaan, ook al ontving de gemeente het eerder.
    expect((await zaken.werkvoorraad(JASMIJN)).map((r) => r.id)).toEqual(['JA-2', 'JA-1']);
  });

  it('GC-224: wie de beoordeling schreef, stelt het besluit niet vast, ook als een ander het concept maakte', async () => {
    // Jasmijn schrijft de beoordeling. Daarna maakt Joris het concept en biedt het aan.
    await beoordelen.slaOp(JASMIJN, 'JA-1', 0, BEOORDELING);
    await woonplaats.legVast(JASMIJN, 'JA-1', { uitkomst: 'in deze gemeente', grond: 'woonadres' });
    await voorbereiden.slaOp(JASMIJN, 'JA-1', 0, CONCEPT);
    await voorbereiden.biedAan(JASMIJN, 'JA-1', 1);
    const JORIS = 'u-joris';
    opslag.concepten = opslag.concepten.map((c) => ({ ...c, actor: JORIS }));
    opslag.aanbiedingen = opslag.aanbiedingen.map((a) => ({ ...a, actor: JORIS }));
    opslag.audit = [];

    // 1. Bij het openen staat al dat ze niet kan vaststellen, en het vaststellen weigert met `eigen zaak`.
    expect((await besluiten.inzien(JASMIJN_MET_TWEE_ROLLEN, 'JA-1')).houdtTegen).toBe('eigen zaak');
    expect(await weigering(stelVast(JASMIJN_MET_TWEE_ROLLEN))).toBe('eigen zaak');
    expect(opslag.audit.at(-1)?.regel).toMatchObject({
      actor: 'u-jasmijn',
      handeling: 'vaststellen en bekendmaken geweigerd',
      objecttype: 'jeugdbesluit',
      objectId: 'JA-1',
      doel: 'jeugdbesluit nemen',
    });
    // 2. Jamila, die niets voorbereidde, kan het wel.
    await expect(stelVast()).resolves.toMatchObject({ id: 'JA-1' });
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

  it('GC-225: zonder functie en mandaatbesluit voor Jeugd kan aanbieden niet; daarna noemt het besluit die van Jeugd', async () => {
    const vanJeugd = { functie: 'teammanager Jeugd', mandaatbesluit: 'Mandaatbesluit Jeugd 2027 (synthetisch)' };
    await beoordelen.slaOp(JASMIJN, 'JA-1', 0, BEOORDELING);
    await woonplaats.legVast(JASMIJN, 'JA-1', { uitkomst: 'in deze gemeente', grond: 'woonadres' });
    await voorbereiden.slaOp(JASMIJN, 'JA-1', 0, CONCEPT);

    // 1. Een van de twee is niet genoeg.
    for (const ondertekening of [
      { functie: null, mandaatbesluit: null },
      { ...vanJeugd, functie: null },
      { ...vanJeugd, mandaatbesluit: null },
    ]) {
      opslag.ondertekening = ondertekening;
      opslag.audit = [];
      expect(await weigering(voorbereiden.biedAan(JASMIJN, 'JA-1', 1))).toBe('gemeente niet ingesteld');
      expect(audit()).toEqual([['u-jasmijn', 'aanbieden geweigerd', 'jeugdbesluit', 'JA-1', 'jeugdhulp beoordelen']]);
    }
    expect(opslag.aanbiedingen).toEqual([]);
    expect(await voorbereiden.inzien(JASMIJN, 'JA-1')).toMatchObject({ stand: 'concept', versie: 1 });

    // 2.
    opslag.ondertekening = vanJeugd;
    expect(await voorbereiden.biedAan(JASMIJN, 'JA-1', 1)).toMatchObject({ stand: 'wacht op vaststellen' });
    await stelVast();
    const besluit = JSON.stringify(opslag.besluiten);
    expect(besluit).toContain('teammanager Jeugd');
    expect(besluit).toContain('Mandaatbesluit Jeugd 2027 (synthetisch)');
  });

  it('aangeboden vóór migratie 0066 en zonder mandaat voor Jeugd: geweigerd zonder de bron te vragen', async () => {
    await aangeboden('JA-1');
    opslag.aanbiedingen = opslag.aanbiedingen.map((a) => ({ ...a, ondertekening: null }));
    opslag.ondertekening = { functie: 'teammanager Jeugd', mandaatbesluit: null };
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

// R-043; ADR-0031, aanvulling 2026-12-23. De ouder van JA-2 stemde niet in met berichten via het portaal.
describe('een besluit per post', () => {
  const BEOORDEELT = 'jeugdhulp beoordelen';
  const NOG_TE_VERSTUREN = 'vastgesteld, nog te versturen';
  const VERSTUREN = 'besluit versturen';
  const open = (wie = JASMIJN) => perPost.openBrief(wie, 'JA-2');
  const verstuurd = (dag: string, wie = JASMIJN) => perPost.legVerzendingVast(wie, 'JA-2', dag);
  const naarAanbieder = () => opslag.aanbieder.toewijzingen.length;

  /** Vastgesteld op maandag 15 maart; een dag later opent de consulent de brief. */
  async function vastgesteld(): Promise<void> {
    await aangeboden('JA-2');
    await stelVast(JAMILA, 1, 'JA-2');
    opslag.audit = [];
    nu = '2027-03-16T10:00:00.000Z';
  }

  it('vaststellen legt de tekst vast en maakt nog niets bekend: geen bericht, geen bezwaartermijn, geen toewijzing', async () => {
    await aangeboden('JA-2');
    expect(await besluiten.inzien(JAMILA, 'JA-2')).toMatchObject({ kanaal: 'post', houdtTegen: null });
    opslag.audit = [];
    expect(await stelVast(JAMILA, 1, 'JA-2')).toEqual({ id: 'JA-2', dagtekening: '2027-03-15', bezwaarTot: null });

    expect(opslag.besluiten).toMatchObject([{ aanvraag: 'JA-2', kanaal: 'post', bekendgemaaktOp: null }]);
    expect(opslag.besluiten[0]?.besluit).not.toHaveProperty('bezwaarTot');
    expect([opslag.berichten, naarAanbieder()]).toEqual([[], 0]);
    expect(audit()).toEqual([['u-jamila', 'vaststellen', 'jeugdbesluit', 'JA-2', NEMEN]]);

    expect(await besluiten.lijst(JAMILA)).toEqual([]);
    const zaak = await zaken.inzien(JASMIJN, 'JA-2');
    expect(zaak).toMatchObject({ besluit: NOG_TE_VERSTUREN, taken: [VERSTUREN] });
    expect(zaak.dossier).toMatchObject({
      openstaand: ['besluit niet bekendgemaakt', 'open taak'],
      bezwaarTot: null,
    });
    expect(await voorbereiden.inzien(JASMIJN, 'JA-2')).toMatchObject({ stand: NOG_TE_VERSTUREN, besluit: null });
    // De beslistermijn loopt nog: de zaak staat niet bij wat klaar is.
    expect((await zaken.werkvoorraad(JASMIJN)).map((r) => r.id)).toEqual(['JA-2', 'JA-1']);
  });

  it('GC-198: vastgesteld op 8 maart, geopend op 9 maart, verstuurd op 10 maart, bezwaar tot en met 21 april', async () => {
    nu = '2027-03-08T10:00:00.000Z';
    await aangeboden('JA-2');
    expect(await stelVast(JAMILA, 1, 'JA-2')).toMatchObject({ dagtekening: '2027-03-08', bezwaarTot: null });
    expect(opslag.besluiten).toMatchObject([
      { kanaal: 'post', programmaversie: 'proefversie', rol: 'jeugdbesluitvormer' },
    ]);
    const zaak = async () => zaken.inzien(JASMIJN, 'JA-2');
    expect(await zaak()).toMatchObject({ besluit: 'vastgesteld, nog te versturen', taken: ['besluit versturen'] });
    expect([opslag.berichten, naarAanbieder()]).toEqual([[], 0]);

    // 5. Geen gezag meer volgens de bron: geen brief, wel een taak. Daarna klopt de bron weer.
    nu = '2027-03-09T10:00:00.000Z';
    const bronKlopt = bron;
    bron = { antwoord: 'tijdelijk geen gezag', uitkomst: 'niet bevoegd' };
    expect(await weigering(open())).toBe('aanvrager niet bevoegd');
    expect((await zaak()).taken).toContain('bevoegdheid veranderd');
    bron = bronKlopt;

    // 2. De tekst van het vaststellen, zonder adres en zonder laatste dag voor bezwaar.
    const brief = await open();
    expect(brief).toMatchObject(opslag.besluiten[0]?.besluit ?? {});
    expect(Object.keys(brief)).not.toContain('bezwaarTot');

    // 4. Verzenddagen die niet kunnen.
    nu = '2027-03-10T15:00:00.000Z';
    expect(await weigering(verstuurd('2027-03-07'))).toBe('verzenddag voor het vaststellen');
    expect(await weigering(verstuurd('2027-03-08'))).toBe('brief nog niet geopend');
    expect(await weigering(verstuurd('2027-03-11'))).toBe('verzenddag in de toekomst');
    expect([opslag.verzendingen, naarAanbieder()]).toEqual([[], 0]);

    // 3. De verzenddag maakt het besluit bekend.
    expect(await verstuurd('2027-03-10')).toMatchObject({ verzondenOp: '2027-03-10', bezwaarTot: '2027-04-21' });
    expect(naarAanbieder()).toBe(1);
    expect((await zaak()).taken).toEqual([]);
    expect(await weigering(verstuurd('2027-03-10'))).toBe('al bekendgemaakt');
  });

  it('GC-200: het kind wordt twaalf op 1 mei 2028, en het besluit gaat door: per post, ook met instemming', async () => {
    nu = '2028-04-30T10:00:00.000Z';
    await aangeboden('JA-1');
    const zaak = async () => zaken.inzien(JASMIJN, 'JA-1');
    // 1. Kai is elf: een besluit van die dag gaat via het portaal.
    expect((await zaak()).taken).toEqual([]);
    expect(await besluiten.inzien(JAMILA, 'JA-1')).toMatchObject({ kanaal: 'portaal', kind: { leeftijd: 11 } });

    // 2. Kai is twaalf.
    nu = '2028-05-01T10:00:00.000Z';
    expect((await zaak()).taken).toEqual(['kind twaalf geworden']);
    expect(await besluiten.inzien(JAMILA, 'JA-1')).toMatchObject({ kanaal: 'post', houdtTegen: null });

    // 5. Zonder gezag weigert het vaststellen, zoals bij een jonger kind. Daarna klopt de bron weer.
    const bronKlopt = bron;
    bron = { antwoord: 'tijdelijk geen gezag', uitkomst: 'niet bevoegd' };
    expect(await weigering(stelVast())).toBe('aanvrager niet bevoegd');
    bron = bronKlopt;

    // 3. Vaststellen lukt; de ouder krijgt geen bericht dat hij niet kan openen.
    expect(await stelVast()).toEqual({ id: 'JA-1', dagtekening: '2028-05-01', bezwaarTot: null });
    expect((await zaak()).besluit).toBe('vastgesteld, nog te versturen');
    expect([opslag.berichten, naarAanbieder()]).toEqual([[], 0]);

    // 4. De brief, en de dag van verzending.
    nu = '2028-05-02T10:00:00.000Z';
    expect(await perPost.openBrief(JASMIJN, 'JA-1')).toMatchObject({ aan: 'Olga Synthetisch' });
    nu = '2028-05-03T15:00:00.000Z';
    expect(await perPost.legVerzendingVast(JASMIJN, 'JA-1', '2028-05-03')).toMatchObject({ bezwaarTot: '2028-06-14' });
    expect([opslag.berichten, naarAanbieder()]).toEqual([[], 1]);
    expect((await zaak()).taken).toEqual(['kind twaalf geworden']);
  });

  it('na het vaststellen verandert niemand de tekst nog', async () => {
    await vastgesteld();
    const na = 'al vastgesteld';
    expect(await weigering(stelVast(JAMILA, 1, 'JA-2'))).toBe(na);
    expect(await weigering(voorbereiden.slaOp(JASMIJN, 'JA-2', 1, CONCEPT))).toBe(na);
    expect(await weigering(voorbereiden.biedAan(JASMIJN, 'JA-2', 1))).toBe(na);
    expect(await weigering(beoordelen.slaOp(JASMIJN, 'JA-2', 1, BEOORDELING))).toBe(na);
    const elders = { uitkomst: 'in een andere gemeente', grond: 'woonadres' };
    expect(await weigering(woonplaats.legVast(JASMIJN, 'JA-2', elders))).toBe(na);
  });

  it('de brief: de vastgestelde tekst voor de aanvrager, met een verse toets van het gezag en één auditregel', async () => {
    await vastgesteld();
    const brief = await open();
    expect(Object.keys(brief).sort()).toEqual([...BRIEF_VELDEN].sort());
    expect(brief).toMatchObject({
      zaaknummer: '2027-000002',
      aan: 'Olga Synthetisch',
      dagtekening: '2027-03-15',
      kind: 'Kai Synthetisch',
      motivering: CONCEPT.motivering,
      rechtsmiddelen: expect.stringContaining('binnen zes weken na de dag waarop dit besluit is bekendgemaakt'),
    });
    expect(opslag.vaststellingen.at(-1)).toMatchObject({ handeling: 'brief openen', uitkomst: 'bevoegd' });
    expect(audit()).toEqual([['u-jasmijn', 'brief openen', 'jeugdbesluit', 'JA-2', BEOORDEELT]]);
    expect(JSON.stringify(opslag.audit)).not.toContain('MERKWOORD');
    // Openen is niet versturen; nog een keer afdrukken mag.
    expect((await zaken.inzien(JASMIJN, 'JA-2')).taken).toEqual([VERSTUREN]);
    expect(await open()).toEqual(brief);
  });

  it('de dag van verzending maakt bekend: de bezwaartermijn loopt vanaf die dag en de aanbieder krijgt zijn bericht', async () => {
    await vastgesteld();
    await open();
    nu = '2027-03-18T10:00:00.000Z';
    opslag.audit = [];
    // Zes weken na 17 maart is woensdag 28 april.
    expect(await verstuurd('2027-03-17')).toEqual({
      id: 'JA-2',
      verzondenOp: '2027-03-17',
      bezwaarTot: '2027-04-28',
    });
    expect(opslag.verzendingen).toEqual([
      { aanvraag: 'JA-2', verzondenOp: '2027-03-17', actor: 'u-jasmijn', tijdstip: nu },
    ]);
    expect([opslag.berichten, naarAanbieder()]).toEqual([[], 1]);
    expect(audit().map(([wie, handeling]) => [wie, handeling])).toEqual([
      ['ketenverzender', 'toewijzen'],
      ['u-jasmijn', 'verzending vastleggen'],
    ]);
    const zaak = await zaken.inzien(JASMIJN, 'JA-2');
    expect(zaak).toMatchObject({ besluit: 'bekendgemaakt', taken: [] });
    expect(zaak.dossier.bezwaarTot).toBe('2027-04-28');
    expect(await voorbereiden.inzien(JASMIJN, 'JA-2')).toMatchObject({
      besluit: { dagtekening: '2027-03-15', bezwaarTot: '2027-04-28' },
      verzondenOp: '2027-03-17',
    });
    expect((await zaken.werkvoorraad(JASMIJN)).map((r) => r.id)).toEqual(['JA-1', 'JA-2']);
  });

  it('valt het einde van de zes weken op een feestdag, dan schuift de laatste dag op', async () => {
    await vastgesteld();
    await open();
    // 16 maart plus zes weken is Koningsdag.
    expect(await verstuurd('2027-03-16')).toMatchObject({ bezwaarTot: '2027-04-28' });
  });

  it.each([
    ['geen dag', '2027-02-30', 'verzenddag is geen datum'],
    ['morgen', '2027-03-20', 'verzenddag in de toekomst'],
    ['voor het vaststellen', '2027-03-14', 'verzenddag voor het vaststellen'],
    ['voordat de brief is geopend', '2027-03-15', 'brief nog niet geopend'],
  ])('%s: geweigerd, en er is niets bekendgemaakt', async (_wat, dag, reden) => {
    await vastgesteld();
    await open();
    nu = '2027-03-19T10:00:00.000Z';
    opslag.audit = [];
    expect(await weigering(verstuurd(dag))).toBe(reden);
    expect([opslag.verzendingen, naarAanbieder()]).toEqual([[], 0]);
    expect(audit()).toEqual([['u-jasmijn', 'verzending vastleggen geweigerd', 'jeugdbesluit', 'JA-2', BEOORDEELT]]);
  });

  it('de dag in Nederland telt: net na middernacht is het hier al morgen', async () => {
    await vastgesteld();
    nu = '2027-03-16T23:30:00.000Z';
    await open();
    expect(await verstuurd('2027-03-17')).toMatchObject({ verzondenOp: '2027-03-17' });
  });

  it('een tweede keer versturen, en een brief na het versturen: geweigerd', async () => {
    await vastgesteld();
    await open();
    await verstuurd('2027-03-16');
    expect(await weigering(verstuurd('2027-03-16'))).toBe('al bekendgemaakt');
    const eerder = gevraagd;
    expect(await weigering(open())).toBe('al bekendgemaakt');
    expect([opslag.verzendingen.length, naarAanbieder(), gevraagd]).toEqual([1, 1, eerder]);
  });

  it('wat nog niet is vastgesteld, of via het portaal gaat, heeft geen brief', async () => {
    await aangeboden('JA-2');
    expect(await weigering(open())).toBe('nog niet vastgesteld');
    expect(await weigering(verstuurd('2027-03-15'))).toBe('nog niet vastgesteld');
    await aangeboden('JA-1');
    await stelVast();
    const voor = gevraagd;
    expect(await weigering(perPost.openBrief(JASMIJN, 'JA-1'))).toBe('al bekendgemaakt');
    expect(gevraagd).toBe(voor);
  });

  it.each([
    ['niet bevoegd', 'aanvrager niet bevoegd', ['bevoegdheid veranderd', VERSTUREN]],
    ['bron niet bereikbaar', 'gezagsbron niet bereikbaar', [VERSTUREN]],
  ] as const)('zegt de toets "%s", dan is er geen brief', async (uitkomst, reden, taken) => {
    await vastgesteld();
    bron = { antwoord: 'eenhoofdig ouderlijk gezag', uitkomst };
    expect(await weigering(open())).toBe(reden);
    expect(opslag.vaststellingen.at(-1)).toMatchObject({ handeling: 'brief openen', uitkomst });
    expect(audit()).toEqual([['u-jasmijn', 'brief openen geweigerd', 'jeugdbesluit', 'JA-2', BEOORDEELT]]);
    expect([...(await zaken.inzien(JASMIJN, 'JA-2')).taken].sort()).toEqual([...taken].sort());
    // Zonder brief is er niets verstuurd.
    expect(await weigering(verstuurd('2027-03-16'))).toBe('brief nog niet geopend');
  });

  it('een blokkade terwijl de bron nadenkt, telt mee', async () => {
    await vastgesteld();
    terwijlDeBronNadenkt = async () => {
      terwijlDeBronNadenkt = async () => undefined;
      await gezag.blokkeer(JASMIJN, 'JA-2', { reden: 'uitspraak nog niet in de bron' });
    };
    expect(await weigering(open())).toBe('aanvrager niet bevoegd');
    // De bron zei "bevoegd", maar er was geen brief: dat telt niet als geopend.
    expect(opslag.vaststellingen.at(-1)).toMatchObject({ handeling: 'brief openen', uitkomst: 'niet bevoegd' });
    expect(await weigering(verstuurd('2027-03-16'))).toBe('brief nog niet geopend');
    expect([opslag.verzendingen, naarAanbieder()]).toEqual([[], 0]);
  });

  it.each([
    ['een andere consulent', JELLE],
    ['de jeugdbesluitvormer', JAMILA],
    ['een medewerker met alleen Wmo-rollen', TARA],
    ['een andere gemeente', { ...JASMIJN, gemeente: HEUVELSTAD }],
  ])('voor %s bestaat het niet', async (_wie, medewerker) => {
    await vastgesteld();
    const eerder = gevraagd;
    await expect(open(medewerker)).rejects.toBeInstanceOf(JeugdaanvraagNietGevonden);
    await expect(verstuurd('2027-03-16', medewerker)).rejects.toBeInstanceOf(JeugdaanvraagNietGevonden);
    expect(opslag.audit.map(({ regel }) => regel.handeling)).toEqual([
      'brief openen geweigerd',
      'verzending vastleggen geweigerd',
    ]);
    expect([opslag.verzendingen, gevraagd]).toEqual([[], eerder]);
  });

  it('bij gezamenlijk gezag komt de taak over de andere ouder pas na het versturen', async () => {
    bron = { antwoord: 'gezamenlijk ouderlijk gezag', uitkomst: 'bevoegd' };
    opslag.gezag['p-ouder p-kind'] = { antwoord: 'gezamenlijk ouderlijk gezag', inOnderzoek: false, op: nu };
    await gezag.legAndereOuderVast(JASMIJN, 'JA-2', {
      uitkomst: 'geen bezwaar gebleken',
      dag: '2027-03-12',
      manier: 'telefoon',
    });
    await vastgesteld();
    expect((await zaken.inzien(JASMIJN, 'JA-2')).taken).toEqual([VERSTUREN]);
    await open();
    await verstuurd('2027-03-16');
    expect((await zaken.inzien(JASMIJN, 'JA-2')).taken).toEqual(['bekendmaking aan de andere ouder']);
  });

  it('een lock die te lang wacht: niets veranderd, wel een auditregel', async () => {
    await vastgesteld();
    await open();
    opslag.audit = [];
    opslag.bezet = true;
    await expect(verstuurd('2027-03-16')).rejects.toBeInstanceOf(MeldingBezet);
    await expect(open()).rejects.toBeInstanceOf(MeldingBezet);
    expect(opslag.verzendingen).toEqual([]);
    expect(opslag.audit.map(({ regel }) => regel.handeling)).toEqual([
      'verzending vastleggen bezet',
      'brief openen bezet',
    ]);
  });
});

it('weigeringen zijn herkenbare fouten', () => {
  expect(new JeugdbesluitOnvolledig(['omvang'])).toBeInstanceOf(JeugdinvoerGeweigerd);
  expect(redenVan(new JeugdstandPastNiet('al aangeboden'))).toBe('al aangeboden');
});

describe('R-043 en R-044: een ander product van dezelfde aanbieder (ADR-0052, aanvulling 2026-12-28)', () => {
  /** De gemeente wijzigt het product van Aanbieder A. */
  const wijzig = (anders: { readonly categorie?: string; readonly code?: string }) => {
    opslag.aanbieder.producten = opslag.aanbieder.producten.map((p) => ({ ...p, ...anders }));
  };
  const taken = async () => (await zaken.inzien(JASMIJN, 'JA-1')).taken;

  it('GC-262: vaststellen geweigerd zonder gevolgen, een taak voor de consulent, en na het vaststellen verandert het product niet meer', async () => {
    wijzig({ code: 'JA01' });
    await aangeboden();
    wijzig({ code: 'JA02' });

    // 1.
    expect(await weigering(stelVast())).toBe('aanbod veranderd');
    expect([opslag.besluiten, opslag.berichten]).toEqual([[], []]);
    expect(audit()).toEqual([['u-jamila', 'vaststellen en bekendmaken geweigerd', 'jeugdbesluit', 'JA-1', NEMEN]]);
    expect(await besluiten.lijst(JAMILA)).toEqual([]);

    // 2.
    expect(await voorbereiden.inzien(JASMIJN, 'JA-1')).toMatchObject({
      stand: 'concept',
      aanbodVeranderd: true,
      inrichtingVeranderd: false,
      productBeeindigd: false,
    });
    expect(await taken()).toEqual(['besluit opnieuw aanbieden']);

    // 3. Per post: tussen het vaststellen en het versturen wijzigt het product nog een keer.
    opslag.aanvragen = opslag.aanvragen.map((a) => ({ ...a, aanvraag: { ...a.aanvraag, instemmingPortaalOp: null } }));
    expect(await voorbereiden.biedAan(JASMIJN, 'JA-1', 1)).toMatchObject({
      stand: 'wacht op vaststellen',
      aanbodVeranderd: false,
      versie: 2,
    });
    await stelVast(JAMILA, 2);
    wijzig({ code: 'JA03' });
    expect(await voorbereiden.inzien(JASMIJN, 'JA-1')).toMatchObject({
      stand: 'vastgesteld, nog te versturen',
      aanbodVeranderd: false,
    });
    await perPost.openBrief(JASMIJN, 'JA-1');
    await perPost.legVerzendingVast(JASMIJN, 'JA-1', '2027-03-15');
    expect(opslag.aanbieder.toewijzingen).toMatchObject([{ aanbieder: 'aanbieder-a', code: 'JA02' }]);
  });

  it('teruggezet zonder opnieuw aan te bieden: de aanbieding geldt weer', async () => {
    const eerst = opslag.aanbieder.producten;
    await aangeboden();
    wijzig({ categorie: '99' });
    expect(await weigering(stelVast())).toBe('aanbod veranderd');
    opslag.aanbieder.producten = eerst;
    await expect(stelVast()).resolves.toMatchObject({ id: 'JA-1' });
  });

  it('een aanbieding van vóór migratie 0118 volgt het product van nu', async () => {
    await aangeboden();
    opslag.aanbiedingen = opslag.aanbiedingen.map((a) => ({ ...a, aanbod: null }));
    wijzig({ code: 'JA02' });
    await expect(stelVast()).resolves.toMatchObject({ id: 'JA-1' });
    expect(opslag.aanbieder.toewijzingen).toMatchObject([{ code: 'JA02' }]);
  });
});

describe('R-043: een aanbieder die stopt (AUD-071)', () => {
  const A = { id: 'aanbieder-a', naam: 'Aanbieder A (synthetisch)', eersteDag: null };
  const B = { id: 'aanbieder-b', naam: 'Aanbieder B (synthetisch)', eersteDag: null, laatsteDag: null };
  const stopt = (laatsteDag: string | null) => {
    opslag.aanbieders = [{ ...A, laatsteDag: laatsteDag === null ? null : kalenderdatum(laatsteDag) }, B];
  };
  beforeEach(() => {
    const product = opslag.aanbieder.producten[0];
    if (product === undefined) throw new Error('De geheugenopslag heeft geen product');
    opslag.aanbieder.producten = [product, { ...product, aanbieder: 'aanbieder-b', agbCode: '00000002' }];
  });
  const taken = async () => (await zaken.inzien(JASMIJN, 'JA-1')).taken;
  const opDag = (dag: string) => {
    nu = `${dag}T10:00:00.000Z`;
  };

  it('GC-249: vaststellen geweigerd zonder gevolgen, een taak voor de consulent, en met een andere aanbieder kan het weer', async () => {
    await aangeboden();
    stopt('2027-03-31');

    // 1. De reden is een 409, geen fout van het systeem.
    expect(await weigering(stelVast())).toBe('product beëindigd');
    expect([opslag.besluiten, opslag.berichten]).toEqual([[], []]);
    expect(audit()).toEqual([['u-jamila', 'vaststellen en bekendmaken geweigerd', 'jeugdbesluit', 'JA-1', NEMEN]]);
    expect(await besluiten.lijst(JAMILA)).toEqual([]);

    // 2.
    expect(await voorbereiden.inzien(JASMIJN, 'JA-1')).toMatchObject({
      stand: 'concept',
      productBeeindigd: true,
      inrichtingVeranderd: false,
      aanbieders: [{ id: 'aanbieder-a', laatsteDag: '2027-03-31' }, { id: 'aanbieder-b' }],
    });
    expect(await taken()).toEqual(['besluit opnieuw aanbieden']);

    // 3.
    expect(await weigering(voorbereiden.biedAan(JASMIJN, 'JA-1', 1))).toBe('product beëindigd');
    expect(opslag.concepten).toHaveLength(1);

    // 4. De taak blijft tot er opnieuw is aangeboden.
    await voorbereiden.slaOp(JASMIJN, 'JA-1', 1, { ...CONCEPT, aanbieder: 'aanbieder-b' });
    expect(await taken()).toEqual(['besluit opnieuw aanbieden']);
    expect(await voorbereiden.biedAan(JASMIJN, 'JA-1', 2)).toMatchObject({
      stand: 'wacht op vaststellen',
      productBeeindigd: false,
      aanbieder: 'aanbieder-b',
    });
    expect(await taken()).toEqual([]);

    // 5. Na de laatste dag kiest niemand hem meer.
    opDag('2027-04-01');
    expect((await voorbereiden.inzien(JASMIJN, 'JA-1')).aanbieders.map((a) => a.id)).toEqual(['aanbieder-b']);
    expect(await weigering(voorbereiden.slaOp(JASMIJN, 'JA-1', 2, { ...CONCEPT, aanbieder: 'aanbieder-a' }))).toBe(
      'onbekende aanbieder',
    );
  });

  it('een product dat later ingaat dan de hulp: te kiezen met de dag erbij, en aanbieden geweigerd', async () => {
    opslag.aanbieders = [{ ...A, eersteDag: kalenderdatum('2027-06-01'), laatsteDag: null }, B];
    await beoordelen.slaOp(JASMIJN, 'JA-1', 0, BEOORDELING);
    await woonplaats.legVast(JASMIJN, 'JA-1', { uitkomst: 'in deze gemeente', grond: 'woonadres' });
    await voorbereiden.slaOp(JASMIJN, 'JA-1', 0, CONCEPT);
    expect((await voorbereiden.inzien(JASMIJN, 'JA-1')).aanbieders).toMatchObject([
      { id: 'aanbieder-a', eersteDag: '2027-06-01' },
      { id: 'aanbieder-b', eersteDag: null },
    ]);
    expect(await weigering(voorbereiden.biedAan(JASMIJN, 'JA-1', 1))).toBe('product nog niet ingegaan');
    expect(opslag.aanbiedingen).toEqual([]);
  });

  it('wie al in het concept staat, blijft te kiezen: de ingangsdatum kan vóór de laatste dag liggen', async () => {
    await aangeboden();
    stopt('2027-03-31');
    opDag('2027-04-02');
    await voorbereiden.slaOp(JASMIJN, 'JA-1', 1, { ...CONCEPT, ingangsdatum: '2027-03-31' });
    expect(await voorbereiden.biedAan(JASMIJN, 'JA-1', 2)).toMatchObject({ stand: 'wacht op vaststellen' });
    await expect(stelVast(JAMILA, 2)).resolves.toMatchObject({ id: 'JA-1' });
  });

  it('teruggezet zonder opnieuw aan te bieden: de aanbieding geldt weer', async () => {
    await aangeboden();
    stopt('2027-03-31');
    stopt(null);
    await expect(stelVast()).resolves.toMatchObject({ id: 'JA-1' });
  });

  it('na het bekendmaken verandert er niets aan het besluit', async () => {
    await aangeboden();
    await stelVast();
    stopt('2027-03-31');
    expect(await voorbereiden.inzien(JASMIJN, 'JA-1')).toMatchObject({
      stand: 'bekendgemaakt',
      productBeeindigd: false,
    });
    expect(await taken()).toEqual([]);
  });

  it('teruggestuurd blijft teruggestuurd', async () => {
    await aangeboden();
    await besluiten.stuurTerug(
      JAMILA,
      'JA-1',
      { versie: 1, beoordelingsversie: 1 },
      'Synthetisch: licht de omvang toe',
    );
    stopt('2027-03-31');
    expect(await voorbereiden.inzien(JASMIJN, 'JA-1')).toMatchObject({
      stand: 'teruggestuurd',
      productBeeindigd: false,
    });
    expect(await taken()).toEqual(['besluit teruggestuurd']);
  });
});
