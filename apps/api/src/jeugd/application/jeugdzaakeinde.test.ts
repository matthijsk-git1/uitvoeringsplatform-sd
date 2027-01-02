import { beforeEach, describe, expect, it } from 'vitest';
import { GEEN_GEZAGSVRAAG } from './besluitroute.testhulp.js';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { zaaknummerBij } from '../../testhulp/zaaknummer.testhulp.js';
import type { Bronantwoord } from '../domain/bevoegdheid.js';
import { JEUGDAANVRAAG_DOORGESTUURD_VELDEN, JeugdaanvraagDoorsturen } from './aanvraag-doorsturen.js';
import { Beoordelen } from './beoordelen.js';
import { BesluitVoorbereiden } from './besluit-voorbereiden.js';
import { GeheugenJeugdwerk, jeugdaanvraag } from './geheugen-jeugdwerk.testhulp.js';
import { toewijzingsberichtenInDeTest } from './geheugen-toewijzing.testhulp.js';
import { GezagBehandelen } from './gezag-behandelen.js';
import { Jeugdbesluiten } from './jeugdbesluiten.js';
import { JeugdaanvraagNietGevonden, type Jeugdmedewerker } from './jeugdmedewerker.js';
import { JEUGDZAAK_GESLOTEN_VELDEN, JEUGDZAAK_HEROPEND_VELDEN, JeugdzaakSluiten } from './jeugdzaak-sluiten.js';
import { JEUGDEINDEBRIEF_VELDEN, JEUGDZAAKEINDE_VELDEN, JeugdzaakeindeInzien } from './jeugdzaakeinde-inzien.js';
import { JeugdzakenBehandelen } from './jeugdzaken-behandelen.js';
import type { GetoetsteAanvrager, KinderenToetsen } from './kinderen-toetsen.js';
import { WoonplaatsVastleggen } from './woonplaats-vastleggen.js';

// R-095 en R-096 Een aanvraag jeugdhulp doorsturen, en een Jeugdzaak sluiten zonder besluit en heropenen (docs/context/jeugd/regels.md; ADR-0055). Hoe het
// gezag wordt gevraagd, toetst `ouderroute.test.ts`; hier zegt de test wat de bron antwoordt. Synthetische ID's.
const namen = ['vlietdorp', 'heuvelstad'];
const VLIETDORP = parseGemeente('vlietdorp', namen);
const HEUVELSTAD = parseGemeente('heuvelstad', namen);
const wie = (id: string, ...rollen: string[]): Jeugdmedewerker => ({ id, gemeente: VLIETDORP, rollen });
const JASMIJN = wie('u-jasmijn', 'jeugdconsulent');
const JELLE = wie('u-jelle', 'jeugdconsulent');
const JAMILA = wie('u-jamila', 'jeugdbesluitvormer');
const TARA = wie('u-jasmijn', 'teamleider', 'toetser', 'besluitvormer', 'consulent');
const DOEL = 'jeugdhulp beoordelen';
const NUMMER_1 = zaaknummerBij('JA-1');
const NUMMER_2 = zaaknummerBij('JA-2');
const NUMMER_3 = zaaknummerBij('JA-3');

let opslag: GeheugenJeugdwerk;
let nu: string;
let doorsturen: JeugdaanvraagDoorsturen;
let sluiten: JeugdzaakSluiten;
let inzien: JeugdzaakeindeInzien;
let zaken: JeugdzakenBehandelen;
let besluiten: Jeugdbesluiten;
let voorbereiden: BesluitVoorbereiden;
let woonplaats: WoonplaatsVastleggen;
let gezag: GezagBehandelen;
/** Wat de bron nu zegt; en wat er gebeurt terwijl ze nadenkt. */
let bron: { antwoord: Bronantwoord; uitkomst: GetoetsteAanvrager['bevoegdheid']['uitkomst'] };
let terwijlDeBronNadenkt: () => Promise<unknown>;
let gevraagd: number;

beforeEach(async () => {
  opslag = new GeheugenJeugdwerk();
  nu = '2027-02-10T10:00:00.000Z';
  bron = { antwoord: 'eenhoofdig ouderlijk gezag', uitkomst: 'bevoegd' };
  terwijlDeBronNadenkt = async () => undefined;
  gevraagd = 0;
  const klok = () => nu;
  const toets: Pick<KinderenToetsen, 'vanDeAanvrager'> = {
    vanDeAanvrager: async (_gemeente, aanvraag, handeling, tijdstip) => {
      gevraagd += 1;
      const { antwoord, uitkomst } = bron;
      await terwijlDeBronNadenkt();
      const rij = { id: `JV-${gevraagd}`, ouder: 'p-ouder', jeugdige: 'p-kind', aanvraag, handeling, tijdstip };
      return {
        bevoegdheid: {
          regel: 'R-039',
          uitkomst,
          andereOuderNodig: antwoord === 'gezamenlijk ouderlijk gezag',
        },
        legVast: (o, onderDeLock = uitkomst) =>
          o.voegVaststellingToe({ ...rij, bron: 'test', antwoord, inOnderzoek: false, uitkomst: onderDeLock }),
      };
    },
  };
  const berichten = toewijzingsberichtenInDeTest();
  let bericht = 0;
  const nieuwId = () => `bericht-${(bericht += 1)}`;
  doorsturen = new JeugdaanvraagDoorsturen(opslag, toets, klok, nieuwId);
  sluiten = new JeugdzaakSluiten(opslag, toets, klok, nieuwId);
  inzien = new JeugdzaakeindeInzien(opslag, toets, klok);
  zaken = new JeugdzakenBehandelen(opslag, klok);
  gezag = new GezagBehandelen(opslag, klok);
  woonplaats = new WoonplaatsVastleggen(opslag, klok);
  voorbereiden = new BesluitVoorbereiden(opslag, berichten, klok);
  besluiten = new Jeugdbesluiten(opslag, toets, GEEN_GEZAGSVRAAG, berichten, klok, nieuwId, 'proefversie');
  opslag.namen = { 'u-jasmijn': 'Jasmijn' };
  opslag.personen = {
    'p-kind': { voornamen: 'Kai', achternaam: 'Synthetisch', geboortedatum: '2018-05-01' },
    'p-ander-kind': { voornamen: 'Lot', achternaam: 'Synthetisch', geboortedatum: '2018-05-01' },
    'p-ouder': { voornamen: 'Olga', achternaam: 'Synthetisch', geboortedatum: '1990-01-01' },
    'p-vader': { voornamen: 'Otto', achternaam: 'Synthetisch', geboortedatum: '1990-01-01' },
  };
  opslag.categorieen = [
    { nummer: '8.1.2', omschrijving: 'Verstrekt', bewaartermijnJaren: 20, grondslag: 'x', resultaat: 'verstrekt' },
  ];
  // Alles over Kai, behalve JA-3. JA-1 van Olga met instemming voor het portaal, JA-2 ook van haar maar zonder, JA-4 van de andere ouder.
  opslag.aanvragen = [
    jeugdaanvraag('JA-1', { instemmingPortaalOp: '2027-02-08T09:15:00.000Z' }),
    jeugdaanvraag('JA-2'),
    jeugdaanvraag('JA-3', { jeugdige: 'p-ander-kind' }),
    jeugdaanvraag('JA-4', { aanvrager: 'p-vader' }),
  ].map((aanvraag) => ({ gemeente: 'vlietdorp', aanvraag }));
  for (const aanvraag of ['JA-1', 'JA-2']) {
    const eerste = { nummer: 1, reden: null, toelichting: null, tijdstip: '2027-02-09T09:00:00.000Z' };
    opslag.toewijzingen.push({ aanvraag, ...eerste, consulent: 'u-jasmijn', actor: 'u-joost' });
    await zaken.pakOp(JASMIJN, aanvraag);
  }
  opslag.audit = [];
});

async function biedBesluitAan(id = 'JA-1'): Promise<void> {
  await new Beoordelen(opslag, () => nu).slaOp(JASMIJN, id, 0, {
    hulpvraag: 'x',
    problemen: 'x',
    nodigeHulp: 'x',
    eigenMogelijkheden: 'x',
    andereWet: 'x',
    betrokkenheidKind: 'x',
    verantwoordelijke: 'jeugdprofessional',
  });
  await woonplaats.legVast(JASMIJN, id, { uitkomst: 'in deze gemeente', grond: 'woonadres' });
  await voorbereiden.slaOp(JASMIJN, id, 0, {
    aanbieder: 'aanbieder-a',
    motivering: 'x',
    ingangsdatum: '2027-04-01',
    einddatum: '2027-09-30',
    omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
  });
  await voorbereiden.biedAan(JASMIJN, id, 1);
  opslag.audit = [];
}
const woontElders = async (id = 'JA-1') => {
  await woonplaats.legVast(JASMIJN, id, { uitkomst: 'in een andere gemeente', grond: 'woonadres' });
  opslag.audit = [];
};
const NAAR = { soort: 'andere gemeente', naar: 'Heuvelstad', dag: '2027-02-10', reden: 'Kai woont nu in Heuvelstad.' };
const INSTANTIE = { ...NAAR, soort: 'andere instantie', naar: 'Instantie X' };
const stuurDoor = (id = 'JA-1', invoer = NAAR, door = JASMIJN) => doorsturen.stuurDoor(door, id, invoer);
const DUBBEL = { reden: 'dubbel', andereZaak: NUMMER_2 };
const sluit = (id = 'JA-1', invoer: { reden?: string; andereZaak?: string } = DUBBEL, door = JASMIJN) =>
  sluiten.sluit(door, id, invoer);
const heropen = (id = 'JA-1', door = JASMIJN) => sluiten.heropen(door, id);
const open = (id = 'JA-2', door = JASMIJN) => inzien.openBrief(door, id);
const stelVast = (id = 'JA-1') => besluiten.stelVast(JAMILA, id, { versie: 1, beoordelingsversie: 1 });
const audit = () => opslag.audit.map(({ regel: r }) => [r.actor, r.handeling, r.objecttype, r.objectId, r.doel]);
const reden = (werk: Promise<unknown>) =>
  werk.then(
    () => 'geslaagd',
    (fout: unknown) => (fout instanceof Error && 'reden' in fout ? fout.reden : fout),
  );
const niets = () =>
  expect([opslag.doorsturingen, opslag.sluithandelingen, opslag.sluitingen, opslag.berichten]).toEqual([
    [],
    [],
    [],
    [],
  ]);

describe('R-095 een aanvraag jeugdhulp doorsturen', () => {
  it('GC-322: pas als de woonplaats elders is vastgelegd; dan gaat het dossier dicht en hoort Olga naar wie, wanneer en waarom', async () => {
    // Gegeven: Olga vroeg op 2027-02-08 aan; zonder een ander einde beslist de gemeente uiterlijk op 2027-04-05.
    expect(await zaken.inzien(JASMIJN, 'JA-1')).toMatchObject({
      datumVanOntvangst: '2027-02-08',
      beslissing: { einddatum: '2027-04-05' },
    });
    opslag.audit = [];

    // 1. Zonder vastlegging, en met de woonplaats hier, gaat ze niet naar een andere gemeente. De bron wordt er niet voor gevraagd.
    expect(await reden(stuurDoor())).toBe('woonplaats niet in een andere gemeente');
    await woonplaats.legVast(JASMIJN, 'JA-1', { uitkomst: 'in deze gemeente', grond: 'woonadres' });
    expect(await reden(stuurDoor())).toBe('woonplaats niet in een andere gemeente');
    expect(gevraagd).toBe(0);
    niets();

    // 2. Woonplaats `in een andere gemeente`: dan wel, naar een `andere gemeente`, op 2027-02-10.
    await woontElders();
    expect(opslag.woonplaatsen.at(-1)).toMatchObject({ uitkomst: 'in een andere gemeente' });
    const antwoord = await stuurDoor();
    expect(opslag.doorsturingen).toMatchObject([{ aanvraag: 'JA-1', soort: 'andere gemeente', naar: 'Heuvelstad' }]);
    expect(antwoord).toEqual({ id: 'JA-1', doorgestuurdOp: '2027-02-10', kanaal: 'portaal' });
    expect(Object.keys(antwoord).sort()).toEqual([...JEUGDAANVRAAG_DOORGESTUURD_VELDEN].sort());
    expect(audit()).toEqual([['u-jasmijn', 'doorsturen', 'jeugdaanvraag', 'JA-1', DOEL]]);
    expect(opslag.vaststellingen.at(-1)).toMatchObject({ handeling: 'doorsturen', uitkomst: 'bevoegd' });
    expect(await zaken.inzien(JASMIJN, 'JA-1')).toMatchObject({
      besluit: 'doorgestuurd',
      stand: 'gesloten',
      termijn: null,
      taken: [],
      dossier: { geslotenOp: nu, openstaand: [], bezwaarTot: null, bewaring: 'geen categorie' },
    });
    expect((await zaken.werkvoorraad(JASMIJN)).map((r) => r.id)).toEqual(['JA-2']);

    // 3. Het bericht voor Olga, met alles wat zij moet weten.
    expect(opslag.berichten).toMatchObject([
      {
        aanvraag: 'JA-1',
        persoon: 'p-ouder',
        soort: 'doorgestuurd',
        inhoud: { dagtekening: '2027-02-10', naar: 'Heuvelstad', doorgestuurdOp: '2027-02-10', reden: NAAR.reden },
        toegankelijkOp: nu,
      },
    ]);
  });

  it('is de ouder niet meer bevoegd, dan kan doorsturen wel en gaat er niets uit', async () => {
    bron = { antwoord: 'eenhoofdig ouderlijk gezag', uitkomst: 'niet bevoegd' };
    expect(await stuurDoor('JA-1', INSTANTIE)).toMatchObject({ kanaal: null });
    expect(opslag.berichten).toEqual([]);
    expect(await reden(open('JA-1'))).toBe('niet in deze stand');
  });

  it('een blokkade terwijl de bron nadenkt, telt mee: er gaat niets uit', async () => {
    terwijlDeBronNadenkt = () => gezag.blokkeer(JASMIJN, 'JA-1', { reden: 'uitspraak nog niet in de bron' });
    expect(await stuurDoor('JA-1', INSTANTIE)).toMatchObject({ kanaal: null });
    expect(opslag.berichten).toEqual([]);
  });

  it('zwijgt de bron, dan gebeurt er niets: een ander moment', async () => {
    bron = { antwoord: 'eenhoofdig ouderlijk gezag', uitkomst: 'bron niet bereikbaar' };
    expect(await reden(stuurDoor('JA-1', INSTANTIE))).toBe('gezagsbron niet bereikbaar');
    expect(await reden(sluit())).toBe('gezagsbron niet bereikbaar');
    niets();
    expect(audit().map((r) => r[1])).toEqual(['doorsturen geweigerd', 'zaak sluiten geweigerd']);
  });

  it('zonder instemming een brief, zo vaak als nodig, met elke keer een toets en een auditregel', async () => {
    expect(await reden(open())).toBe('niet in deze stand');
    expect(await stuurDoor('JA-2', INSTANTIE)).toMatchObject({ kanaal: 'post' });
    expect(opslag.berichten).toEqual([]);
    opslag.audit = [];
    nu = '2027-02-12T10:00:00.000Z';
    const brief = await open();
    expect(Object.keys(brief).sort()).toEqual([...JEUGDEINDEBRIEF_VELDEN].sort());
    expect(brief).toMatchObject({
      zaaknummer: NUMMER_2,
      aan: 'Olga Synthetisch',
      doorsturing: { dagtekening: '2027-02-10', kind: 'Kai Synthetisch', naar: 'Instantie X' },
      sluiting: null,
    });
    expect(await open()).toEqual(brief);
    expect(audit()).toEqual(Array(2).fill(['u-jasmijn', 'eindebrief openen', 'jeugdaanvraag', 'JA-2', DOEL]));
    bron = { antwoord: 'eenhoofdig ouderlijk gezag', uitkomst: 'niet bevoegd' };
    expect(await reden(open())).toBe('aanvrager niet bevoegd');
  });

  it('niet als er een besluit is aangeboden of vastgesteld, en daarna nooit meer', async () => {
    await biedBesluitAan();
    expect(await reden(stuurDoor('JA-1', INSTANTIE))).toBe('besluit aangeboden');
    await stelVast();
    expect(await reden(stuurDoor('JA-1', INSTANTIE))).toBe('al bekendgemaakt');
    await stuurDoor('JA-2', INSTANTIE);
    expect(await reden(stuurDoor('JA-2', INSTANTIE))).toBe('dossier gesloten');
    expect(await reden(heropen('JA-2'))).toBe('doorgestuurd');
    expect(await reden(sluit('JA-2', { reden: 'overleden' }))).toBe('dossier gesloten');
  });

  it('een fout in de invoer is 422 en vraagt de bron niets', async () => {
    expect(await reden(stuurDoor('JA-1', { ...NAAR, naar: ' ' }))).toBe('naam van de ontvanger ontbreekt');
    expect(await reden(stuurDoor('JA-1', { ...NAAR, dag: '2027-02-07' }))).toBe('dag van doorsturen voor de ontvangst');
    expect(gevraagd).toBe(0);
    niets();
  });

  it('een fout bij het sluiten van het dossier: niets half', async () => {
    opslag.sluitingen.push = () => {
      throw new Error('kapot');
    };
    await expect(stuurDoor('JA-1', INSTANTIE)).rejects.toThrow('kapot');
    expect([opslag.doorsturingen, opslag.berichten, opslag.audit]).toEqual([[], [], []]);
  });
});

describe('R-096 een Jeugdzaak sluiten zonder besluit en heropenen', () => {
  it('GC-323: als dubbel met de andere zaak, of na overlijden; heropenen zet de zaak terug met dezelfde beslisdatum', async () => {
    // Gegeven: aangevraagd op 2027-02-08; gesloten op 2027-02-17, woensdag.
    expect((await zaken.inzien(JASMIJN, 'JA-1')).datumVanOntvangst).toBe('2027-02-08');
    nu = '2027-02-17T10:00:00.000Z';
    opslag.audit = [];

    // 2. Het nummer van een ander kind, een onbekend nummer en het eigen nummer geven hetzelfde antwoord.
    for (const andereZaak of [NUMMER_3, '2027-999999', NUMMER_1, '']) {
      expect(await reden(sluit('JA-1', { reden: 'dubbel', andereZaak }))).toBe('andere zaak niet gevonden');
    }
    // 3. Alleen `dubbel` en `overleden`.
    expect((await inzien.inzien(JASMIJN, 'JA-1')).sluitredenen).toEqual(['dubbel', 'overleden']);
    for (const r of ['cliënt wil niet verder', 'geen aanvraag gedaan']) {
      expect(await reden(sluit('JA-1', { reden: r }))).toBe('er is een aanvraag');
    }
    expect(await reden(sluit('JA-1', {}))).toBe('onbekende reden van sluiten');
    expect(gevraagd).toBe(0);
    niets();
    opslag.audit = [];

    // 1. `JA-1` is `dubbel` met `JA-2`, die Olga zelf aanvroeg: haar nummer staat in het bericht.
    const antwoord = await sluit();
    expect(antwoord).toEqual({ id: 'JA-1', geslotenOp: '2027-02-17', reden: 'dubbel', kanaal: 'portaal' });
    expect(Object.keys(antwoord).sort()).toEqual([...JEUGDZAAK_GESLOTEN_VELDEN].sort());
    expect(audit()).toEqual([['u-jasmijn', 'zaak sluiten', 'jeugdaanvraag', 'JA-1', DOEL]]);
    expect(opslag.berichten).toMatchObject([{ aanvraag: 'JA-1', soort: 'zaak gesloten' }]);
    expect(JSON.stringify(opslag.berichten[0])).toContain(NUMMER_2);
    expect(await zaken.inzien(JASMIJN, 'JA-1')).toMatchObject({
      besluit: 'gesloten',
      stand: 'gesloten',
      termijn: null,
      taken: [],
      dossier: { geslotenOp: nu, openstaand: [], bewaring: 'geen categorie' },
    });
    expect((await zaken.werkvoorraad(JASMIJN)).map((r) => r.id)).toEqual(['JA-2']);

    // 5. Heropenen: de uiterste beslisdatum is dan nog steeds 2027-04-05.
    nu = '2027-02-19T10:00:00.000Z';
    const heropend = await heropen();
    expect(heropend).toEqual({ id: 'JA-1', heropendOp: '2027-02-19' });
    expect(Object.keys(heropend).sort()).toEqual([...JEUGDZAAK_HEROPEND_VELDEN].sort());
    expect(await zaken.inzien(JASMIJN, 'JA-1')).toMatchObject({
      stand: 'in behandeling',
      beslissing: { einddatum: '2027-04-05' },
      dossier: { geslotenOp: null, bewaring: null },
    });

    // 1. Vroeg een andere ouder de zaak aan, dan staat haar nummer niet in het bericht.
    await sluit('JA-1', { reden: 'dubbel', andereZaak: zaaknummerBij('JA-4') });
    expect(opslag.berichten).toHaveLength(2);
    expect(JSON.stringify(opslag.berichten[1])).not.toContain(zaaknummerBij('JA-4'));
    await heropen();

    // 4. Bij `overleden` gaat er niets uit, en wordt het gezag niet gevraagd.
    const voorheen = gevraagd;
    expect(await sluit('JA-1', { reden: 'overleden' })).toMatchObject({ reden: 'overleden', kanaal: null });
    expect(opslag.berichten).toHaveLength(2);
    expect(gevraagd).toBe(voorheen);
    expect(await reden(open('JA-1'))).toBe('niet in deze stand');
  });

  it('het verloop: wie wat wanneer deed, met de vaste velden en met wat er nu kan', async () => {
    expect(await inzien.inzien(JASMIJN, 'JA-1')).toMatchObject({
      doorsturenKanNiet: null,
      andereGemeenteKanNiet: 'woonplaats niet in een andere gemeente',
      sluitenKanNiet: null,
      heropenenKan: false,
    });
    await sluit('JA-2', { reden: 'dubbel', andereZaak: NUMMER_1 });
    const dicht = await inzien.inzien(JASMIJN, 'JA-2');
    expect(dicht).toMatchObject({
      zaaknummer: NUMMER_2,
      doorsturenKanNiet: 'zaak gesloten',
      sluitenKanNiet: 'zaak gesloten',
      heropenenKan: true,
      sluitredenen: [],
    });
    await heropen('JA-2');
    const { verloop } = await inzien.inzien(JASMIJN, 'JA-2');
    const vast = { vastgelegdOp: '2027-02-10', door: 'Jasmijn' };
    expect(verloop).toEqual([
      { handeling: 'gesloten', ...vast, reden: 'dubbel', andereZaak: NUMMER_1, kanaal: 'post' },
      { handeling: 'heropend', ...vast, reden: null, andereZaak: null, kanaal: null },
    ]);
    await stuurDoor('JA-2', INSTANTIE);
    const einde = await inzien.inzien(JASMIJN, 'JA-2');
    expect(einde).toMatchObject({ doorsturenKanNiet: 'doorgestuurd', heropenenKan: false });
    expect(einde.doorsturing).toMatchObject({ naar: 'Instantie X', ...vast, kanaal: 'post' });
    expect(Object.keys(einde).sort()).toEqual([...JEUGDZAAKEINDE_VELDEN.antwoord].sort());
    expect(Object.keys(einde.doorsturing ?? {}).sort()).toEqual([...JEUGDZAAKEINDE_VELDEN.doorsturing].sort());
    expect(Object.keys(verloop[0] ?? {}).sort()).toEqual([...JEUGDZAAKEINDE_VELDEN.verloop].sort());
  });

  it('de brief bij een sluiting noemt het nummer ook alleen als de ouder die zaak zelf aanvroeg', async () => {
    await sluit('JA-2', { reden: 'dubbel', andereZaak: zaaknummerBij('JA-4') });
    expect(await open()).toMatchObject({ doorsturing: null, sluiting: { geslotenOp: '2027-02-10' } });
    expect(JSON.stringify(await open())).not.toContain(zaaknummerBij('JA-4'));
    await heropen('JA-2');
    expect(await reden(open())).toBe('niet in deze stand');
    await sluit('JA-2', { reden: 'dubbel', andereZaak: NUMMER_1 });
    expect(JSON.stringify(await open())).toContain(NUMMER_1);
  });

  it('ook als het besluit al is aangeboden; na het vaststellen niet meer. Heropend is het opnieuw aan te bieden', async () => {
    await biedBesluitAan();
    await sluit('JA-1', { reden: 'overleden' });
    expect(await besluiten.lijst(JAMILA)).toEqual([]);
    expect(await reden(stelVast())).toBe('zaak gesloten');
    await heropen();
    await stelVast();
    expect(await reden(sluit('JA-1', { reden: 'overleden' }))).toBe('al bekendgemaakt');
    expect(await reden(heropen())).toBe('al bekendgemaakt');
  });

  it('twee zaken sluiten elkaar niet: de andere moet open zijn', async () => {
    await sluit();
    expect(await reden(sluit('JA-2', { reden: 'dubbel', andereZaak: NUMMER_1 }))).toBe('andere zaak niet gevonden');
  });

  it('werkt iemand aan de andere zaak, dan bezet: niets veranderd, wel een auditregel', async () => {
    opslag.bezetteAanvragen.add('JA-2');
    await expect(sluit()).rejects.toBeInstanceOf(MeldingBezet);
    expect(audit().map((r) => r[1])).toEqual(['zaak sluiten bezet']);
    niets();
  });

  it('heropenen kan alleen bij een gesloten zaak; een gesloten zaak is verder dicht', async () => {
    expect(await reden(heropen())).toBe('zaak niet gesloten');
    await sluit();
    expect(await reden(sluit())).toBe('dossier gesloten');
    expect(await reden(stuurDoor('JA-1', INSTANTIE))).toBe('dossier gesloten');
    expect(await reden(zaken.pakOp(JASMIJN, 'JA-1'))).toBe('dossier gesloten');
  });

  it('pas na het oppakken', async () => {
    opslag.oppakkingen = [];
    expect(await reden(sluit())).toBe('nog niet opgepakt');
    expect(await reden(stuurDoor('JA-1', INSTANTIE))).toBe('nog niet opgepakt');
    expect(await inzien.inzien(JASMIJN, 'JA-1')).toMatchObject({
      doorsturenKanNiet: 'nog niet opgepakt',
      sluitenKanNiet: 'nog niet opgepakt',
      sluitredenen: [],
    });
  });

  it('is het kind twaalf, dan een brief: de ouder kan het portaal niet meer openen (R-039)', async () => {
    nu = '2030-05-01T10:00:00.000Z';
    expect(await sluit()).toMatchObject({ kanaal: 'post' });
    expect(opslag.berichten).toEqual([]);
  });
});

describe('wie mag dit', () => {
  it.each([
    ['een andere consulent', JELLE],
    ['de jeugdbesluitvormer', JAMILA],
    ['een medewerker met alleen Wmo-rollen', TARA],
    ['een andere gemeente', { ...JASMIJN, gemeente: HEUVELSTAD }],
  ])('voor %s bestaat het niet', async (_wie, medewerker) => {
    const pogingen = [
      stuurDoor('JA-1', INSTANTIE, medewerker),
      sluit('JA-1', DUBBEL, medewerker),
      sluit('JA-1', { reden: 'overleden' }, medewerker),
      heropen('JA-1', medewerker),
      open('JA-1', medewerker),
      inzien.inzien(medewerker, 'JA-1'),
    ];
    for (const poging of pogingen) await expect(poging).rejects.toBeInstanceOf(JeugdaanvraagNietGevonden);
    expect(opslag.audit.map(({ gemeente, regel }) => [gemeente, regel.handeling]).sort()).toEqual(
      [
        'doorsturen geweigerd',
        'eindebrief openen geweigerd',
        'raadplegen geweigerd',
        'zaak heropenen geweigerd',
        'zaak sluiten geweigerd',
        'zaak sluiten geweigerd',
      ].map((h) => [medewerker.gemeente, h]),
    );
    expect(gevraagd).toBe(0);
    niets();
  });

  it('de dag telt in Nederlandse tijd', async () => {
    nu = '2027-02-10T23:30:00.000Z';
    expect(await sluit()).toMatchObject({ geslotenOp: kalenderdatum('2027-02-11') });
  });
});
