import { beforeEach, describe, expect, it } from 'vitest';
import { GEEN_GEZAGSVRAAG } from './besluitroute.testhulp.js';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Bronantwoord } from '../domain/bevoegdheid.js';
import { Beoordelen } from './beoordelen.js';
import { BesluitVoorbereiden } from './besluit-voorbereiden.js';
import { DossierSluiten } from './dossier-sluiten.js';
import { GeheugenJeugdwerk, jeugdaanvraag } from './geheugen-jeugdwerk.testhulp.js';
import { toewijzingsberichtenInDeTest } from './geheugen-toewijzing.testhulp.js';
import { GezagBehandelen } from './gezag-behandelen.js';
import {
  JEUGDAANVRAAG_INGETROKKEN_VELDEN,
  JeugdaanvraagIntrekken,
  JEUGDINTREKKINGSBRIEF_VELDEN,
} from './jeugdaanvraag-intrekken.js';
import { Jeugdbesluiten } from './jeugdbesluiten.js';
import { JeugdaanvraagNietGevonden, type Jeugdmedewerker } from './jeugdmedewerker.js';
import { JeugdzakenBehandelen } from './jeugdzaken-behandelen.js';
import type { GetoetsteAanvrager, KinderenToetsen } from './kinderen-toetsen.js';
import { WoonplaatsVastleggen } from './woonplaats-vastleggen.js';

// R-049 Een aanvraag jeugdhulp intrekken (docs/context/jeugd/regels.md; ADR-0045, aanvulling Jeugd). Hoe het gezag wordt gevraagd,
// toetst `ouderroute.test.ts`; hier zegt de test wat de bron antwoordt. Synthetische ID's.
const namen = ['vlietdorp', 'heuvelstad'];
const VLIETDORP = parseGemeente('vlietdorp', namen);
const HEUVELSTAD = parseGemeente('heuvelstad', namen);
const wie = (id: string, ...rollen: string[]): Jeugdmedewerker => ({ id, gemeente: VLIETDORP, rollen });
const JASMIJN = wie('u-jasmijn', 'jeugdconsulent');
const JELLE = wie('u-jelle', 'jeugdconsulent');
const JAMILA = wie('u-jamila', 'jeugdbesluitvormer');
const TARA = wie('u-jasmijn', 'teamleider', 'toetser', 'besluitvormer', 'consulent');
const INVOER = { dag: '2027-03-12', weg: 'telefoon' };
const DOEL = 'jeugdhulp beoordelen';

let opslag: GeheugenJeugdwerk;
let nu: string;
let intrekken: JeugdaanvraagIntrekken;
let zaken: JeugdzakenBehandelen;
let besluiten: Jeugdbesluiten;
let voorbereiden: BesluitVoorbereiden;
let gezag: GezagBehandelen;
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
      const rij = { id: `JV-${gevraagd}`, ouder: 'p-ouder', jeugdige: 'p-kind', aanvraag, handeling, tijdstip };
      return {
        bevoegdheid: { regel: 'R-039', uitkomst, andereOuderNodig },
        legVast: (o, onderDeLock = uitkomst) =>
          o.voegVaststellingToe({ ...rij, bron: 'test', antwoord, inOnderzoek: false, uitkomst: onderDeLock }),
      };
    },
  };
  const berichten = toewijzingsberichtenInDeTest();
  intrekken = new JeugdaanvraagIntrekken(opslag, toets, klok, () => 'bericht-1');
  zaken = new JeugdzakenBehandelen(opslag, klok);
  gezag = new GezagBehandelen(opslag, klok);
  voorbereiden = new BesluitVoorbereiden(opslag, berichten, klok);
  besluiten = new Jeugdbesluiten(opslag, toets, GEEN_GEZAGSVRAAG, berichten, klok, () => 'bericht-2', 'proefversie');
  opslag.personen = {
    'p-kind': { voornamen: 'Kai', achternaam: 'Synthetisch', geboortedatum: '2016-05-01' },
    'p-ouder': { voornamen: 'Olga', achternaam: 'Synthetisch', geboortedatum: '1990-01-01' },
  };
  opslag.categorieen = [
    { nummer: '8.1.2', omschrijving: 'Verstrekt', bewaartermijnJaren: 20, grondslag: 'x', resultaat: 'verstrekt' },
  ];
  // JA-1 met instemming voor het portaal, JA-2 zonder.
  opslag.aanvragen = [
    { gemeente: 'vlietdorp', aanvraag: jeugdaanvraag('JA-1', { instemmingPortaalOp: '2027-02-08T09:15:00.000Z' }) },
    { gemeente: 'vlietdorp', aanvraag: jeugdaanvraag('JA-2') },
  ];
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
  const woonplaats = { uitkomst: 'in deze gemeente', grond: 'woonadres' };
  await new WoonplaatsVastleggen(opslag, () => nu).legVast(JASMIJN, id, woonplaats);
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
const trekIn = (id = 'JA-1', invoer = INVOER, door = JASMIJN) => intrekken.trekIn(door, id, invoer);
const open = (id = 'JA-2', door = JASMIJN) => intrekken.openBrief(door, id);
const stelVast = (id = 'JA-1') => besluiten.stelVast(JAMILA, id, { versie: 1, beoordelingsversie: 1 });
const audit = () => opslag.audit.map(({ regel: r }) => [r.actor, r.handeling, r.objecttype, r.objectId, r.doel]);
const reden = (werk: Promise<unknown>) =>
  werk.then(
    () => 'geslaagd',
    (fout: unknown) => (fout instanceof Error && 'reden' in fout ? fout.reden : fout),
  );
const niets = () => expect([opslag.intrekkingen, opslag.sluitingen, opslag.berichten]).toEqual([[], [], []]);

describe('R-049 een aanvraag jeugdhulp intrekken', () => {
  it('GC-204: Olga belt op 12 maart, Jasmijn legt het op 15 maart vast; geen besluit, het dossier dicht en een bevestiging', async () => {
    await biedBesluitAan();

    // 5. Deze dagen kunnen niet, en de bron wordt er niet voor gevraagd.
    expect(await reden(trekIn('JA-1', { ...INVOER, dag: '2027-02-07' }))).toBe('dag van intrekken voor de aanvraag');
    expect(await reden(trekIn('JA-1', { ...INVOER, dag: '2027-03-16' }))).toBe('dag van intrekken in de toekomst');
    expect(gevraagd).toBe(0);

    // 4. Heeft een andere ouder ook het gezag, dan weigert het systeem.
    bron = { antwoord: 'gezamenlijk ouderlijk gezag', uitkomst: 'bevoegd' };
    expect(await reden(trekIn())).toBe('andere ouder heeft ook het gezag');
    niets();
    expect(audit()).toEqual(
      Array(3).fill(['u-jasmijn', 'aanvraag intrekken geweigerd', 'jeugdaanvraag', 'JA-1', DOEL]),
    );
    bron = { antwoord: 'eenhoofdig ouderlijk gezag', uitkomst: 'bevoegd' };
    opslag.audit = [];

    // 1. De intrekking, met één auditregel en een verse toets van het gezag; het dossier is dicht zonder open taken.
    const antwoord = await trekIn();
    expect(antwoord).toEqual({ id: 'JA-1', ingetrokkenOp: '2027-03-12', weg: 'telefoon', kanaal: 'portaal' });
    expect(Object.keys(antwoord).sort()).toEqual([...JEUGDAANVRAAG_INGETROKKEN_VELDEN].sort());
    expect(audit()).toEqual([['u-jasmijn', 'aanvraag intrekken', 'jeugdaanvraag', 'JA-1', DOEL]]);
    expect(opslag.vaststellingen.at(-1)).toMatchObject({
      handeling: 'intrekken',
      aanvraag: 'JA-1',
      uitkomst: 'bevoegd',
    });
    expect(await zaken.inzien(JASMIJN, 'JA-1')).toMatchObject({
      besluit: 'ingetrokken',
      stand: 'gesloten',
      termijn: null,
      taken: [],
      intrekking: { ingetrokkenOp: '2027-03-12', weg: 'telefoon', vastgelegdOp: nu, kanaal: 'portaal' },
      toewijzing: null,
      dossier: { geslotenOp: nu, openstaand: [], bezwaarTot: null, bewaring: 'geen categorie' },
    });
    expect((await zaken.werkvoorraad(JASMIJN)).map((r) => r.id)).toEqual(['JA-2']);

    // 2. Het bericht voor Olga.
    expect(opslag.berichten).toMatchObject([
      {
        aanvraag: 'JA-1',
        persoon: 'p-ouder',
        soort: 'aanvraag ingetrokken',
        inhoud: { dagtekening: '2027-03-15', aanvraagdatum: '2027-02-08', kind: 'Kai Synthetisch' },
        toegankelijkOp: nu,
      },
    ]);

    // 3. Daarna kan er niets meer.
    expect(await besluiten.lijst(JAMILA)).toEqual([]);
    expect(await reden(stelVast())).toBe('ingetrokken');
    expect(await reden(trekIn())).toBe('dossier gesloten');
    expect(await reden(voorbereiden.biedAan(JASMIJN, 'JA-1', 1))).toBe('dossier gesloten');
    expect([opslag.besluiten, opslag.aanbieder.toewijzingen]).toEqual([[], []]);
  });

  it('zonder instemming geen bericht maar een brief, zo vaak als nodig, met elke keer een toets en een auditregel', async () => {
    expect(await reden(open())).toBe('niet ingetrokken');
    expect(await trekIn('JA-2')).toMatchObject({ kanaal: 'post' });
    expect(opslag.berichten).toEqual([]);
    opslag.audit = [];
    nu = '2027-03-18T10:00:00.000Z';
    const brief = await open();
    expect(Object.keys(brief).sort()).toEqual([...JEUGDINTREKKINGSBRIEF_VELDEN].sort());
    expect(brief).toMatchObject({
      zaaknummer: '2027-000002',
      aan: 'Olga Synthetisch',
      kind: 'Kai Synthetisch',
      dagtekening: '2027-03-15',
      ingetrokkenOp: '2027-03-12',
      weg: 'telefoon',
    });
    expect(await open()).toEqual(brief);
    expect(audit()).toEqual(Array(2).fill(['u-jasmijn', 'intrekkingsbrief openen', 'jeugdaanvraag', 'JA-2', DOEL]));
    expect(opslag.vaststellingen.at(-1)).toMatchObject({ handeling: 'intrekkingsbrief openen', aanvraag: 'JA-2' });

    bron = { antwoord: 'eenhoofdig ouderlijk gezag', uitkomst: 'niet bevoegd' };
    expect(await reden(open())).toBe('aanvrager niet bevoegd');
  });

  it('is het kind twaalf, dan een brief: de ouder kan het portaal niet meer openen (R-039)', async () => {
    nu = '2028-05-01T10:00:00.000Z';
    expect(await trekIn()).toMatchObject({ kanaal: 'post' });
    expect(opslag.berichten).toEqual([]);
    expect(await open('JA-1')).toMatchObject({ dagtekening: '2028-05-01' });
  });

  it('staat de bevestiging in het portaal, dan is er geen brief', async () => {
    await trekIn();
    expect(await reden(open('JA-1'))).toBe('staat in het portaal');
  });

  it.each([
    ['niet bevoegd', 'aanvrager niet bevoegd', ['bevoegdheid veranderd']],
    ['bron niet bereikbaar', 'gezagsbron niet bereikbaar', []],
  ] as const)('de bron zegt "%s": geweigerd, en de aanvraag loopt door', async (uitkomst, waarom, taken) => {
    bron = { antwoord: 'eenhoofdig ouderlijk gezag', uitkomst };
    expect(await reden(trekIn())).toBe(waarom);
    niets();
    expect(await zaken.inzien(JASMIJN, 'JA-1')).toMatchObject({ stand: 'in behandeling', intrekking: null, taken });
  });

  it('een blokkade terwijl de bron nadenkt, telt mee', async () => {
    terwijlDeBronNadenkt = () => gezag.blokkeer(JASMIJN, 'JA-1', { reden: 'uitspraak nog niet in de bron' });
    expect(await reden(trekIn())).toBe('aanvrager niet bevoegd');
    expect(opslag.vaststellingen.at(-1)).toMatchObject({ handeling: 'intrekken', uitkomst: 'niet bevoegd' });
    niets();
  });

  it('na het vaststellen kan het niet meer, ook niet als het besluit nog op de post moet of net is vastgesteld', async () => {
    await biedBesluitAan('JA-2');
    terwijlDeBronNadenkt = async () => {
      terwijlDeBronNadenkt = async () => undefined;
      await stelVast('JA-2');
    };
    expect(await reden(trekIn('JA-2'))).toBe('al vastgesteld');
    expect(gevraagd).toBe(2);
    expect(await reden(trekIn('JA-2'))).toBe('al vastgesteld');
    expect(gevraagd).toBe(2);
    niets();
    await biedBesluitAan('JA-1');
    await stelVast('JA-1');
    expect(await reden(trekIn('JA-1'))).toBe('al bekendgemaakt');
  });

  it('pas na het oppakken, en niet bij een dossier dat al dicht is', async () => {
    opslag.oppakkingen = opslag.oppakkingen.filter((o) => o.aanvraag !== 'JA-2');
    expect(await reden(trekIn('JA-2'))).toBe('nog niet opgepakt');
    await trekIn('JA-1');
    await expect(new DossierSluiten(opslag, () => nu).sluit(JASMIJN, 'JA-1')).rejects.toMatchObject({
      reden: 'dossier gesloten',
    });
  });

  it.each([
    ['een andere consulent', JELLE],
    ['de jeugdbesluitvormer', JAMILA],
    ['een medewerker met alleen Wmo-rollen', TARA],
    ['een andere gemeente', { ...JASMIJN, gemeente: HEUVELSTAD }],
  ])('voor %s bestaat het niet', async (_wie, medewerker) => {
    await expect(trekIn('JA-1', INVOER, medewerker)).rejects.toBeInstanceOf(JeugdaanvraagNietGevonden);
    await expect(open('JA-2', medewerker)).rejects.toBeInstanceOf(JeugdaanvraagNietGevonden);
    expect(opslag.audit.map(({ gemeente, regel }) => [gemeente, regel.handeling])).toEqual([
      [medewerker.gemeente, 'aanvraag intrekken geweigerd'],
      [medewerker.gemeente, 'intrekkingsbrief openen geweigerd'],
    ]);
    expect(gevraagd).toBe(0);
    niets();
  });

  it('een lock die te lang wacht: niets veranderd, wel een auditregel', async () => {
    opslag.bezet = true;
    await expect(trekIn()).rejects.toBeInstanceOf(MeldingBezet);
    expect(opslag.audit.map(({ regel }) => regel.handeling)).toEqual(['aanvraag intrekken bezet']);
    niets();
  });

  it('een fout bij het sluiten: geen halve intrekking', async () => {
    opslag.sluitingen.push = () => {
      throw new Error('kapot');
    };
    await expect(trekIn()).rejects.toThrow('kapot');
    expect([opslag.intrekkingen, opslag.berichten, opslag.audit]).toEqual([[], [], []]);
  });

  it('de dag telt in Nederlandse tijd', async () => {
    nu = '2027-03-15T23:30:00.000Z';
    expect(await trekIn('JA-1', { ...INVOER, dag: '2027-03-16' })).toMatchObject({ ingetrokkenOp: '2027-03-16' });
    expect(opslag.berichten[0]?.inhoud).toMatchObject({ dagtekening: kalenderdatum('2027-03-16') });
  });
});
