import { describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { MeldingNietGevonden } from '../../wmo-melding/application/melding-inzien.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Brp } from '../../personen/application/brp.js';
import { TESTBSN_A } from '../../testhulp/bsn.testhulp.js';
import type { Besluitinrichting } from '../domain/conceptbeschikking.js';
import { BeschikkingPerPost } from './beschikking-per-post.js';
import { BeschikkingVoorbereiden } from './beschikking-voorbereiden.js';
import type { Berichtenformaat } from './berichtenformaat.js';
import { Besluiten } from './besluiten.js';
import { BeschikkingGeweigerd, StandVeranderd } from './dossier.js';
import { GeheugenAanvraagopslag } from './geheugen-aanvraagopslag.testhulp.js';
import { BeschikkingVaststellen } from './vaststellen.js';
import { BERICHT_PAST } from './vaststellen.testhulp.js';

// GC-192 tot en met GC-195 (docs/context/wmo-aanvraag/golden-cases/; ADR-0037, aanvulling 2026-12-23; #533): een
// aanbieding en haar goedkeuring gelden voor één versie van het verslag. GC-212 en GC-213 (aanvulling 2026-12-24; AUD-016): en voor de
// toets en de ondertekening van dat moment. GC-260 en GC-261 (ADR-0052, aanvulling 2026-12-28): en voor de aanbieder en het product. M-1 is van Kees (P-1), toegewezen aan C-15
// (Fatima); aanvraag A-1; T-2 toetst en T-1 stelt vast. De ID's zijn synthetisch [A].
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const FATIMA = { id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] };
const TOETSER = { id: 'T-2', gemeente: vlietdorp, rollen: ['toetser'] };
const BESLUITVORMER = { id: 'T-1', gemeente: vlietdorp, rollen: ['besluitvormer'] };
const CONCEPT = {
  motivering: 'Synthetische motivering, geschreven bij versie 1 van het verslag.',
  ingangsdatum: '2027-03-01',
  einddatum: '2027-08-31',
  omvang: { volume: 3, eenheid: 'uur', frequentie: 'per week' },
};
const V1 = { versie: 1, verslagversie: 1 };
const VERSLAG_VERANDERD = { reden: 'verslag veranderd' };

function opzet(toets: 'altijd' | 'nooit', verslag: 'met verslag' | 'zonder verslag' = 'met verslag') {
  const opslag = new GeheugenAanvraagopslag();
  if (opslag.instelling === undefined) throw new Error('De geheugenopslag heeft geen instelling');
  opslag.instelling = { ...opslag.instelling, toets };
  opslag.bsns.set('P-1', TESTBSN_A);
  opslag.meldingen = [
    {
      id: 'M-1',
      zaaknummer: '2027-000001',
      meldingsdatum: '2027-01-11',
      toegewezenAan: 'C-15',
      status: 'in behandeling',
      team: 'T-V1',
      eersteVerstrekking: null,
    },
  ];
  opslag.cliënten.set('M-1', 'P-1');
  opslag.instemmingen.add('P-1');
  opslag.aanvragen = [
    {
      id: 'A-1',
      melding: 'M-1',
      voorziening: { id: 'hulp-bij-het-huishouden', naam: 'hulp bij het huishouden' },
      aanvraagdatum: kalenderdatum('2027-02-08'),
      weg: 'portaal',
      ontvangenOp: '2027-02-08T09:15:00.000Z',
      geregistreerdOp: null,
      geregistreerdDoor: null,
    },
  ];
  /** Een verstrekking, of een verwerkte correctie (R-017): de laatst verstrekte versie wordt deze. */
  const verstrek = (versie: number) =>
    opslag.verslagen.set('M-1', {
      verslag: 'V-1',
      versie,
      verstrektOp: `2027-02-${String(versie * 5).padStart(2, '0')}T09:00:00.000Z`,
      onderwerpen: [],
    });
  if (verslag === 'met verslag') verstrek(1);
  const nu = () => '2027-02-15T10:00:00.000Z';
  let teller = 0;
  const brp: Brp = {
    bevraag: async () => ({
      voornamen: 'Kees',
      achternaam: 'de Hoop',
      voorvoegsel: 'de',
      geslachtsnaam: 'Hoop',
      geslacht: 'man',
      geboortedatum: '1967-04-19',
      straat: 'Groenewegje',
      huisnummer: '135',
      huisnummerGetal: 135,
      postcode: '2515LR',
      woonplaats: "'s-Gravenhage",
    }),
  };
  const formaat: Berichtenformaat = {
    maakToewijzingsbericht: (bericht) => JSON.stringify(bericht),
    leesRetourbericht: () => {
      throw new Error('niet in deze test');
    },
  };
  const nieuwId = () => `ID-${(teller += 1)}`;
  return {
    opslag,
    verstrek,
    /** De beheerder wijzigt de instelling van de gemeente. */
    stelIn: (anders: Partial<Besluitinrichting>) => {
      if (opslag.instelling === undefined) throw new Error('De geheugenopslag heeft geen instelling');
      opslag.instelling = { ...opslag.instelling, ...anders };
    },
    voorbereiden: new BeschikkingVoorbereiden(opslag, nu, BERICHT_PAST),
    besluiten: new Besluiten(opslag, nu),
    vaststellen: new BeschikkingVaststellen(opslag, nu, nieuwId, 'proefversie', brp, formaat),
    perPost: new BeschikkingPerPost(opslag, nu, nieuwId, brp, formaat),
    audit: () => opslag.audit.map((a) => `${a.regel.actor}: ${a.regel.handeling} (${a.regel.doel})`),
    /** De auditregels als velden, voor de tests met een GC-nummer: die noemen elke verwachte waarde letterlijk. */
    regels: () => opslag.audit.map((a) => a.regel),
    /** Wat een bekendmaking achterlaat; na een weigering is dat allemaal nul. */
    gevolgen: () => ({
      beschikkingen: opslag.beschikkingen.length,
      berichten: opslag.berichten.length,
      toewijzingen: opslag.toewijzingen.length,
      uitgaand: opslag.uitgaand.length,
      status: opslag.meldingen[0]?.status,
    }),
  };
}

type Opzet = ReturnType<typeof opzet>;
const NIETS = { beschikkingen: 0, berichten: 0, toewijzingen: 0, uitgaand: 0, status: 'in behandeling' };
const BEKENDGEMAAKT = { beschikkingen: 1, berichten: 1, toewijzingen: 1, uitgaand: 1, status: 'afgerond' };

const fout = async (belofte: Promise<unknown>): Promise<unknown> =>
  belofte.then(
    () => undefined,
    (f: unknown) => f,
  );

/** Fatima bereidt voor en biedt aan op versie 1 van het verslag. */
async function aangeboden(o: Opzet): Promise<void> {
  await o.voorbereiden.opslaan(FATIMA, 'M-1', CONCEPT, null);
  await o.voorbereiden.aanbieden(FATIMA, 'M-1', V1);
}

async function goedgekeurd(o: Opzet): Promise<void> {
  await aangeboden(o);
  await o.besluiten.keurGoed(TOETSER, 'A-1', V1);
}

describe('R-028, R-029 en R-030: een nieuwe versie van het verslag laat de aanbieding vervallen', () => {
  it('GC-192: na de goedkeuring: vaststellen geweigerd zonder gevolgen, opnieuw aanbieden en toetsen, dan één beschikking op versie 2', async () => {
    const o = opzet('altijd');
    await goedgekeurd(o);
    const gezien = await o.besluiten.inzien(BESLUITVORMER, 'A-1');
    expect((await o.besluiten.lijst(BESLUITVORMER)).besluiten).toHaveLength(1);
    o.verstrek(2);
    o.opslag.audit = [];

    // 1 en 2. Vanaf het scherm dat al open stond.
    const f = await fout(
      o.vaststellen.stelVast(BESLUITVORMER, 'A-1', {
        versie: gezien.concept.versie,
        verslagversie: gezien.verslag?.versie ?? null,
      }),
    );
    expect(f).toBeInstanceOf(StandVeranderd);
    expect(f).toMatchObject({ reden: 'verslag veranderd' });
    expect(o.opslag.beschikkingen).toEqual([]);
    expect(o.opslag.berichten.filter((b) => b.persoon === 'P-1')).toEqual([]);
    expect(o.opslag.toewijzingen).toEqual([]);
    expect(o.opslag.uitgaand).toEqual([]);
    expect(o.opslag.meldingen.find((m) => m.id === 'M-1')?.status).not.toBe('afgerond');
    expect(o.regels()).toEqual([
      {
        actor: 'T-1',
        actortype: 'medewerker',
        handeling: 'vaststellen en bekendmaken geweigerd',
        objecttype: 'beschikking',
        objectId: 'A-1',
        doel: 'besluit nemen',
      },
    ]);

    // 3. Ook na opnieuw openen telt de oude goedkeuring niet.
    expect(await o.voorbereiden.inzien(FATIMA, 'M-1')).toMatchObject({
      stand: 'aanbieding vervallen',
      teruggestuurd: null,
      vast: { verslag: { versie: 2 } },
    });
    o.opslag.audit = [];
    expect((await o.besluiten.lijst(BESLUITVORMER)).besluiten).toEqual([]);
    expect((await o.besluiten.lijst(TOETSER)).besluiten).toEqual([]);
    expect(await fout(o.besluiten.inzien(BESLUITVORMER, 'A-1'))).toBeInstanceOf(MeldingNietGevonden);
    expect(o.audit()).toEqual(['T-1: raadplegen geweigerd (besluit nemen)']);
    expect(await fout(o.vaststellen.stelVast(BESLUITVORMER, 'A-1', { versie: 1, verslagversie: 2 }))).toMatchObject({
      reden: 'verslag veranderd',
    });
    expect(o.gevolgen()).toEqual(NIETS);

    // 4. Een kopie als nieuwe versie van het concept; de oude aanbieding en de oude goedkeuring blijven bewaard.
    const opnieuw = await o.voorbereiden.aanbieden(FATIMA, 'M-1', { versie: 1, verslagversie: 2 });
    expect(opnieuw).toMatchObject({ stand: 'wacht op toets', concept: { versie: 2, ...CONCEPT } });
    expect(o.opslag.aanbiedingen.map((a) => [a.volgnummer, a.verslagversie])).toEqual([
      [1, 1],
      [2, 2],
    ]);
    expect(o.opslag.toetsen.map((t) => t.volgnummer)).toEqual([1]);
    const V2 = { versie: 2, verslagversie: 2 };
    expect(await fout(o.vaststellen.stelVast(BESLUITVORMER, 'A-1', V2))).toMatchObject({ reden: 'toets ontbreekt' });

    // 5. Precies één beschikking, ook na nog een poging.
    await o.besluiten.keurGoed(TOETSER, 'A-1', V2);
    await o.vaststellen.stelVast(BESLUITVORMER, 'A-1', V2);
    expect(o.opslag.beschikkingen).toMatchObject([{ volgnummer: 2, inhoud: { verslag: { versie: 2 } } }]);
    expect(await fout(o.vaststellen.stelVast(BESLUITVORMER, 'A-1', V2))).toMatchObject({ reden: 'al bekendgemaakt' });
    expect(o.gevolgen()).toEqual(BEKENDGEMAAKT);
  });

  it('GC-193: zonder toets vervalt de aanbieding ook; daarna één beschikking op versie 2, die niet meer verandert', async () => {
    const o = opzet('nooit');
    await aangeboden(o);
    o.verstrek(2);

    expect(await fout(o.vaststellen.stelVast(BESLUITVORMER, 'A-1', V1))).toMatchObject({ reden: 'verslag veranderd' });
    expect(o.gevolgen()).toEqual(NIETS);

    expect(await o.voorbereiden.aanbieden(FATIMA, 'M-1', { versie: 1, verslagversie: 2 })).toMatchObject({
      stand: 'wacht op vaststellen',
    });
    await o.vaststellen.stelVast(BESLUITVORMER, 'A-1', { versie: 2, verslagversie: 2 });
    const vastgesteld = structuredClone(o.opslag.beschikkingen);
    expect(vastgesteld).toMatchObject([{ inhoud: { verslag: { versie: 2 } } }]);

    o.verstrek(3);
    expect(await o.voorbereiden.inzien(FATIMA, 'M-1')).toMatchObject({ stand: 'bekendgemaakt' });
    expect(await fout(o.vaststellen.stelVast(BESLUITVORMER, 'A-1', { versie: 2, verslagversie: 3 }))).toMatchObject({
      reden: 'al bekendgemaakt',
    });
    expect(o.opslag.beschikkingen).toEqual(vastgesteld);
  });

  it('GC-194: aangeboden en goedgekeurd zonder verslag; het eerste verslag laat de aanbieding vervallen', async () => {
    const ZONDER = { versie: 1, verslagversie: null };
    const o = opzet('altijd', 'zonder verslag');
    await o.voorbereiden.opslaan(FATIMA, 'M-1', CONCEPT, null);
    expect(await o.voorbereiden.aanbieden(FATIMA, 'M-1', ZONDER)).toMatchObject({ stand: 'wacht op toets' });
    expect(o.opslag.aanbiedingen).toMatchObject([{ verslagversie: 0 }]);
    await o.besluiten.keurGoed(TOETSER, 'A-1', ZONDER);
    o.verstrek(1);

    expect(await o.voorbereiden.inzien(FATIMA, 'M-1')).toMatchObject({ stand: 'aanbieding vervallen' });
    expect(await fout(o.vaststellen.stelVast(BESLUITVORMER, 'A-1', ZONDER))).toMatchObject({
      reden: 'verslag veranderd',
    });
    expect(o.gevolgen()).toEqual(NIETS);

    await o.voorbereiden.aanbieden(FATIMA, 'M-1', V1);
    await o.besluiten.keurGoed(TOETSER, 'A-1', { versie: 2, verslagversie: 1 });
    await o.vaststellen.stelVast(BESLUITVORMER, 'A-1', { versie: 2, verslagversie: 1 });
    expect(o.opslag.beschikkingen).toMatchObject([{ inhoud: { verslag: { versie: 1 } } }]);
  });

  it('zonder verstrekt verslag, en zonder dat er een komt, kan de hele weg zoals altijd (GC-194)', async () => {
    const ZONDER = { versie: 1, verslagversie: null };
    const o = opzet('altijd', 'zonder verslag');
    await o.voorbereiden.opslaan(FATIMA, 'M-1', CONCEPT, null);
    await o.voorbereiden.aanbieden(FATIMA, 'M-1', ZONDER);
    await o.besluiten.keurGoed(TOETSER, 'A-1', ZONDER);
    await o.vaststellen.stelVast(BESLUITVORMER, 'A-1', ZONDER);
    expect(o.opslag.beschikkingen).toMatchObject([{ inhoud: { verslag: null } }]);
  });

  it('GC-195: vóór de toets: goedkeuren, terugsturen en aanbieden vanaf een oud scherm worden geweigerd', async () => {
    const o = opzet('altijd');
    await aangeboden(o);

    // 3. Een verzoek om een correctie verstrekt nog geen nieuwe versie: de laatst verstrekte blijft versie 1.
    expect(o.opslag.verslagen.get('M-1')?.versie).toBe(1);
    expect(await o.besluiten.inzien(TOETSER, 'A-1')).toMatchObject({ stand: 'wacht op toets' });

    o.verstrek(2);
    o.opslag.audit = [];
    expect(await fout(o.besluiten.keurGoed(TOETSER, 'A-1', V1))).toMatchObject({ reden: 'verslag veranderd' });
    expect(await fout(o.besluiten.stuurTerug(TOETSER, 'A-1', { ...V1, reden: 'Synthetisch: te kort' }))).toMatchObject({
      reden: 'verslag veranderd',
    });
    expect(o.opslag.toetsen.filter((t) => t.door === 'T-2')).toEqual([]);
    expect(await fout(o.voorbereiden.aanbieden(FATIMA, 'M-1', V1))).toMatchObject({ reden: 'verslag veranderd' });
    expect(o.opslag.aanbiedingen).toHaveLength(1);
    expect(o.opslag.versies).toHaveLength(1);
    expect(o.regels().map((r) => [r.actor, r.handeling, r.objectId])).toEqual([
      ['T-2', 'toetsen geweigerd', 'A-1'],
      ['T-2', 'terugsturen geweigerd', 'A-1'],
      ['C-15', 'beschikking voorbereiden geweigerd', 'A-1'],
    ]);

    expect(await o.voorbereiden.aanbieden(FATIMA, 'M-1', { versie: 1, verslagversie: 2 })).toMatchObject({
      stand: 'wacht op toets',
    });
    expect(o.opslag.cliënten.get('M-1')).toBe('P-1');
  });

  it('ook de eerste keer aanbieden kan niet op een versie die niet meer de laatste is (GC-195)', async () => {
    const o = opzet('altijd');
    await o.voorbereiden.opslaan(FATIMA, 'M-1', CONCEPT, null);
    o.verstrek(2);

    expect(await fout(o.voorbereiden.aanbieden(FATIMA, 'M-1', V1))).toMatchObject(VERSLAG_VERANDERD);
    expect(o.opslag.aanbiedingen).toEqual([]);
  });

  it('zonder nieuwe versie van het verslag verandert er niets: goedkeuren en vaststellen slagen (GC-195)', async () => {
    const o = opzet('altijd');
    await goedgekeurd(o);
    await o.vaststellen.stelVast(BESLUITVORMER, 'A-1', V1);
    expect(o.gevolgen()).toEqual(BEKENDGEMAAKT);
    expect(o.opslag.beschikkingen).toMatchObject([{ inhoud: { verslag: { versie: 1 } } }]);
  });

  it('een veranderd concept na het vervallen: gewoon een nieuwe versie, die de consulent aanbiedt', async () => {
    const o = opzet('altijd');
    await goedgekeurd(o);
    o.verstrek(2);

    const anders = { ...CONCEPT, motivering: 'Synthetisch: aangepast aan versie 2.' };
    expect(await o.voorbereiden.opslaan(FATIMA, 'M-1', anders, 1)).toMatchObject({
      stand: 'concept',
      concept: { versie: 2 },
    });
    expect(await o.voorbereiden.aanbieden(FATIMA, 'M-1', { versie: 2, verslagversie: 2 })).toMatchObject({
      stand: 'wacht op toets',
      concept: { versie: 2 },
    });
  });
});

describe('wat de consulent, de toetser en de besluitvormer meesturen', () => {
  it.each([
    ['zonder versie van het verslag', { versie: 1 }],
    ['met "geen verslag", terwijl er een is', { versie: 1, verslagversie: null }],
    ['met een andere versie van het verslag', { versie: 1, verslagversie: 2 }],
  ])('%s: 409 `verslag veranderd` bij elke handeling, zonder dat er iets wordt vastgelegd', async (_naam, invoer) => {
    const o = opzet('altijd');
    await o.voorbereiden.opslaan(FATIMA, 'M-1', CONCEPT, null);
    expect(await fout(o.voorbereiden.aanbieden(FATIMA, 'M-1', invoer))).toMatchObject(VERSLAG_VERANDERD);
    expect(o.opslag.aanbiedingen).toEqual([]);

    await o.voorbereiden.aanbieden(FATIMA, 'M-1', V1);
    expect(await fout(o.besluiten.keurGoed(TOETSER, 'A-1', invoer))).toMatchObject(VERSLAG_VERANDERD);
    expect(await fout(o.besluiten.stuurTerug(TOETSER, 'A-1', { ...invoer, reden: 'Synthetisch' }))).toMatchObject(
      VERSLAG_VERANDERD,
    );
    expect(o.opslag.toetsen).toEqual([]);

    await o.besluiten.keurGoed(TOETSER, 'A-1', V1);
    expect(await fout(o.vaststellen.stelVast(BESLUITVORMER, 'A-1', invoer))).toMatchObject(VERSLAG_VERANDERD);
    expect(o.gevolgen()).toEqual(NIETS);
  });

  it('een veranderd concept heet `concept veranderd`, ook als het verslag intussen veranderde en opnieuw is aangeboden', async () => {
    const o = opzet('altijd');
    await aangeboden(o);
    o.verstrek(2);
    await o.voorbereiden.aanbieden(FATIMA, 'M-1', { versie: 1, verslagversie: 2 });

    expect(await fout(o.besluiten.keurGoed(TOETSER, 'A-1', V1))).toMatchObject({ reden: 'concept veranderd' });
  });
});

describe('R-028, R-029 en R-030: een andere toets of ondertekening laat de aanbieding vervallen', () => {
  it('GC-212: een andere ondertekening na de goedkeuring: vaststellen geweigerd zonder gevolgen, opnieuw aanbieden en toetsen', async () => {
    const o = opzet('altijd');
    o.stelIn({ functie: 'teammanager Wmo', mandaatbesluit: 'Mandaatbesluit 2026 (synthetisch)' });
    await goedgekeurd(o);
    o.stelIn({ functie: 'afdelingshoofd', mandaatbesluit: 'Mandaatbesluit 2027 (synthetisch)' });
    o.opslag.audit = [];

    // 1.
    expect(await fout(o.vaststellen.stelVast(BESLUITVORMER, 'A-1', V1))).toMatchObject({
      reden: 'inrichting veranderd',
    });
    expect(o.gevolgen()).toEqual(NIETS);
    expect(o.regels().map((r) => [r.actor, r.handeling, r.objectId])).toEqual([
      ['T-1', 'vaststellen en bekendmaken geweigerd', 'A-1'],
    ]);

    // 2.
    expect(await o.voorbereiden.inzien(FATIMA, 'M-1')).toMatchObject({
      stand: 'aanbieding vervallen',
      vervallenDoor: 'inrichting veranderd',
    });
    expect((await o.besluiten.lijst(BESLUITVORMER)).besluiten).toEqual([]);

    // 3. Dezelfde tekst als nieuwe versie; de oude goedkeuring telt niet mee.
    expect(await o.voorbereiden.aanbieden(FATIMA, 'M-1', V1)).toMatchObject({
      stand: 'wacht op toets',
      vervallenDoor: null,
      concept: { versie: 2, ...CONCEPT },
    });
    const V2 = { versie: 2, verslagversie: 1 };
    await o.besluiten.keurGoed(TOETSER, 'A-1', V2);
    await o.vaststellen.stelVast(BESLUITVORMER, 'A-1', V2);
    expect(o.gevolgen()).toEqual(BEKENDGEMAAKT);
    const besluit = JSON.stringify(o.opslag.beschikkingen);
    expect(besluit).toContain('afdelingshoofd');
    expect(besluit).toContain('Mandaatbesluit 2027 (synthetisch)');
    expect(besluit).not.toContain('teammanager Wmo');

    // Daarna verandert een vastgesteld besluit niet meer mee.
    o.stelIn({ functie: 'teammanager Wmo' });
    expect(await o.voorbereiden.inzien(FATIMA, 'M-1')).toMatchObject({ stand: 'bekendgemaakt', vervallenDoor: null });
  });

  it('GC-213: een toets die er bij komt of wegvalt laat een aangeboden besluit niet ongemerkt door', async () => {
    // 1. De toets valt weg terwijl het besluit erop wacht.
    const weg = opzet('altijd');
    await aangeboden(weg);
    weg.stelIn({ toets: 'nooit' });
    expect((await weg.besluiten.lijst(BESLUITVORMER)).besluiten).toEqual([]);
    expect(await fout(weg.vaststellen.stelVast(BESLUITVORMER, 'A-1', V1))).toMatchObject({
      reden: 'inrichting veranderd',
    });
    expect(weg.gevolgen()).toEqual(NIETS);
    expect(await weg.voorbereiden.aanbieden(FATIMA, 'M-1', V1)).toMatchObject({ stand: 'wacht op vaststellen' });

    // 2. De toets komt erbij terwijl het besluit op vaststellen wacht.
    const erbij = opzet('nooit');
    await aangeboden(erbij);
    erbij.stelIn({ toets: 'altijd' });
    expect((await erbij.besluiten.lijst(TOETSER)).besluiten).toEqual([]);
    expect(await fout(erbij.besluiten.keurGoed(TOETSER, 'A-1', V1))).toMatchObject({ reden: 'inrichting veranderd' });
    expect(erbij.opslag.toetsen).toEqual([]);
    expect(await erbij.voorbereiden.aanbieden(FATIMA, 'M-1', V1)).toMatchObject({ stand: 'wacht op toets' });

    // 3. Teruggezet zonder opnieuw aan te bieden: wat er was aangeboden, klopt weer.
    const terug = opzet('altijd');
    await goedgekeurd(terug);
    terug.stelIn({ toets: 'nooit' });
    terug.stelIn({ toets: 'altijd' });
    await terug.vaststellen.stelVast(BESLUITVORMER, 'A-1', V1);
    expect(terug.gevolgen()).toEqual(BEKENDGEMAAKT);
  });

  it('veranderde ook het verslag, dan heet het `verslag veranderd`', async () => {
    const o = opzet('altijd');
    await goedgekeurd(o);
    o.stelIn({ functie: 'afdelingshoofd' });
    o.verstrek(2);
    expect(await o.voorbereiden.inzien(FATIMA, 'M-1')).toMatchObject({ vervallenDoor: 'verslag veranderd' });
    expect(await fout(o.vaststellen.stelVast(BESLUITVORMER, 'A-1', V1))).toMatchObject(VERSLAG_VERANDERD);
  });

  it('een aanbieding van vóór migratie 0066 volgt de instelling van nu, zoals toen', async () => {
    const o = opzet('altijd');
    await goedgekeurd(o);
    o.opslag.aanbiedingen = o.opslag.aanbiedingen.map((a) => ({ ...a, inrichting: null }));
    o.stelIn({ functie: 'afdelingshoofd' });
    await o.vaststellen.stelVast(BESLUITVORMER, 'A-1', V1);
    expect(o.gevolgen()).toEqual(BEKENDGEMAAKT);
  });
});

describe('een product dat stopt (R-028, AUD-071)', () => {
  const HULP = 'hulp-bij-het-huishouden';
  const LAATSTE_DAG = '2027-02-28';
  const GESTOPT = { reden: 'product beëindigd' };

  it('GC-248: na de goedkeuring stopt het product: vaststellen geweigerd zonder gevolgen, en met een eerdere ingangsdatum kan het weer', async () => {
    const o = opzet('altijd');
    await goedgekeurd(o);
    o.opslag.stopProduct(HULP, kalenderdatum(LAATSTE_DAG));
    o.opslag.audit = [];

    // 1. De reden is een 409, geen fout van het systeem.
    const geweigerd = await fout(o.vaststellen.stelVast(BESLUITVORMER, 'A-1', V1));
    expect(geweigerd).toBeInstanceOf(StandVeranderd);
    expect(geweigerd).toMatchObject({ reden: 'product beëindigd' });
    expect(o.gevolgen()).toEqual(NIETS);
    expect(o.regels().map((r) => [r.actor, r.handeling, r.objectId])).toEqual([
      ['T-1', 'vaststellen en bekendmaken geweigerd', 'A-1'],
    ]);

    // 2.
    expect(await o.voorbereiden.inzien(FATIMA, 'M-1')).toMatchObject({
      stand: 'aanbieding vervallen',
      vervallenDoor: 'product beëindigd',
      laatsteDag: '2027-02-28',
    });
    expect((await o.besluiten.lijst(BESLUITVORMER)).besluiten).toEqual([]);

    // 3.
    const opnieuw = await fout(o.voorbereiden.aanbieden(FATIMA, 'M-1', V1));
    expect(opnieuw).toBeInstanceOf(BeschikkingGeweigerd);
    expect(opnieuw).toMatchObject(GESTOPT);
    expect(o.opslag.versies).toHaveLength(1);

    // 4. Op de laatste dag zelf kan hulp nog ingaan.
    await o.voorbereiden.opslaan(FATIMA, 'M-1', { ...CONCEPT, ingangsdatum: '2027-02-28' }, 1);
    const V2 = { versie: 2, verslagversie: 1 };
    expect(await o.voorbereiden.aanbieden(FATIMA, 'M-1', V2)).toMatchObject({ stand: 'wacht op toets' });
    await o.besluiten.keurGoed(TOETSER, 'A-1', V2);
    await o.vaststellen.stelVast(BESLUITVORMER, 'A-1', V2);
    expect(o.gevolgen()).toEqual(BEKENDGEMAAKT);

    // 5.
    o.opslag.stopProduct(HULP, kalenderdatum('2027-01-31'));
    expect(await o.voorbereiden.inzien(FATIMA, 'M-1')).toMatchObject({ stand: 'bekendgemaakt', vervallenDoor: null });
  });

  it('terwijl het op de toets wacht: goedkeuren en terugsturen kunnen ook niet meer', async () => {
    const o = opzet('altijd');
    await aangeboden(o);
    o.opslag.stopProduct(HULP, kalenderdatum(LAATSTE_DAG));
    expect(await fout(o.besluiten.keurGoed(TOETSER, 'A-1', V1))).toMatchObject(GESTOPT);
    expect(await fout(o.besluiten.stuurTerug(TOETSER, 'A-1', { ...V1, reden: 'Synthetisch' }))).toMatchObject(GESTOPT);
    expect(o.opslag.toetsen).toEqual([]);
  });

  it('een laatste dag na de ingangsdatum verandert niets, en zonder laatste dag geldt de aanbieding weer', async () => {
    const o = opzet('altijd');
    await goedgekeurd(o);
    o.opslag.stopProduct(HULP, kalenderdatum('2027-03-01'));
    expect(await o.voorbereiden.inzien(FATIMA, 'M-1')).toMatchObject({ stand: 'wacht op vaststellen' });
    o.opslag.stopProduct(HULP, kalenderdatum(LAATSTE_DAG));
    o.opslag.stopProduct(HULP, null);
    await o.vaststellen.stelVast(BESLUITVORMER, 'A-1', V1);
    expect(o.gevolgen()).toEqual(BEKENDGEMAAKT);
  });

  it('een aanbieding van vóór migratie 0066 vervalt wel als het product stopt', async () => {
    const o = opzet('altijd');
    await goedgekeurd(o);
    o.opslag.aanbiedingen = o.opslag.aanbiedingen.map((a) => ({ ...a, inrichting: null }));
    o.opslag.stopProduct(HULP, kalenderdatum(LAATSTE_DAG));
    expect(await fout(o.vaststellen.stelVast(BESLUITVORMER, 'A-1', V1))).toMatchObject(GESTOPT);
  });

  it('is het besluit vastgesteld voor de post, dan houdt een gestopt product het versturen niet tegen', async () => {
    const o = opzet('altijd');
    o.opslag.instemmingen.clear();
    await goedgekeurd(o);
    await o.vaststellen.stelVast(BESLUITVORMER, 'A-1', V1);
    o.opslag.stopProduct(HULP, kalenderdatum(LAATSTE_DAG));
    expect(await o.voorbereiden.inzien(FATIMA, 'M-1')).toMatchObject({ stand: 'vastgesteld, nog te versturen' });
  });
});

describe('een aanbieding van vóór migratie 0054', () => {
  it('zonder vastgelegde versie: open vervalt ze één keer, en opnieuw aanbieden werkt', async () => {
    const o = opzet('altijd');
    await goedgekeurd(o);
    o.opslag.aanbiedingen = o.opslag.aanbiedingen.map((a) => ({ ...a, verslagversie: null }));

    expect(await o.voorbereiden.inzien(FATIMA, 'M-1')).toMatchObject({ stand: 'aanbieding vervallen' });
    expect((await o.besluiten.lijst(BESLUITVORMER)).besluiten).toEqual([]);
    expect(await fout(o.vaststellen.stelVast(BESLUITVORMER, 'A-1', V1))).toMatchObject(VERSLAG_VERANDERD);

    expect(await o.voorbereiden.aanbieden(FATIMA, 'M-1', V1)).toMatchObject({ stand: 'wacht op toets' });
  });

  it('zonder vastgelegde versie: bekendgemaakt blijft bekendgemaakt, en teruggestuurd blijft teruggestuurd', async () => {
    const klaar = opzet('altijd');
    await goedgekeurd(klaar);
    await klaar.vaststellen.stelVast(BESLUITVORMER, 'A-1', V1);
    klaar.opslag.aanbiedingen = klaar.opslag.aanbiedingen.map((a) => ({ ...a, verslagversie: null }));
    expect(await klaar.voorbereiden.inzien(FATIMA, 'M-1')).toMatchObject({ stand: 'bekendgemaakt' });

    const terug = opzet('altijd');
    await aangeboden(terug);
    await terug.besluiten.stuurTerug(TOETSER, 'A-1', { ...V1, reden: 'Synthetisch: te kort' });
    terug.verstrek(2);
    expect(await terug.voorbereiden.inzien(FATIMA, 'M-1')).toMatchObject({
      stand: 'teruggestuurd',
      teruggestuurd: { reden: 'Synthetisch: te kort' },
    });
  });
});

describe('een andere aanbieder of een ander product (R-028, R-031; ADR-0052, aanvulling 2026-12-28)', () => {
  const HULP = 'hulp-bij-het-huishouden';
  const VLIETDORP = {
    aanbieder: 'aanbieder-vlietdorp',
    naam: 'Aanbieder Vlietdorp (synthetisch)',
    categorie: '01',
    code: 'VH01',
  };
  const NOORD = { aanbieder: 'aanbieder-noord', naam: 'Aanbieder Noord (synthetisch)', categorie: '01', code: 'NH01' };
  const VERANDERD = { reden: 'aanbod veranderd' };
  /** De gemeente laat een andere aanbieder deze voorziening leveren. */
  const naarNoord = (o: Opzet) => o.opslag.wijzigProduct(HULP, NOORD);
  const perPost = async (o: Opzet) => {
    o.opslag.instemmingen.clear();
    await goedgekeurd(o);
    await o.vaststellen.stelVast(BESLUITVORMER, 'A-1', V1);
  };

  it('GC-260: na de goedkeuring een andere aanbieder: vaststellen geweigerd zonder gevolgen, en opnieuw aanbieden met de nieuwe op het scherm', async () => {
    const o = opzet('altijd');
    await goedgekeurd(o);
    expect(await o.besluiten.inzien(BESLUITVORMER, 'A-1')).toMatchObject({
      aanbod: { naam: 'Aanbieder Vlietdorp (synthetisch)', code: 'VH01' },
    });
    naarNoord(o);
    o.opslag.audit = [];

    // 1.
    const geweigerd = await fout(o.vaststellen.stelVast(BESLUITVORMER, 'A-1', V1));
    expect(geweigerd).toBeInstanceOf(StandVeranderd);
    expect(geweigerd).toMatchObject({ reden: 'aanbod veranderd' });
    expect(o.gevolgen()).toEqual(NIETS);
    expect(o.regels().map((r) => [r.actor, r.handeling, r.objectId])).toEqual([
      ['T-1', 'vaststellen en bekendmaken geweigerd', 'A-1'],
    ]);

    // 2.
    expect(await o.voorbereiden.inzien(FATIMA, 'M-1')).toMatchObject({
      stand: 'aanbieding vervallen',
      vervallenDoor: 'aanbod veranderd',
      aanbod: { naam: 'Aanbieder Noord (synthetisch)', code: 'NH01' },
    });
    expect((await o.besluiten.lijst(BESLUITVORMER)).besluiten).toEqual([]);

    // 3. Het scherm stond nog open met de oude aanbieder.
    const oudScherm = await fout(o.voorbereiden.aanbieden(FATIMA, 'M-1', { ...V1, aanbod: VLIETDORP }));
    expect(oudScherm).toBeInstanceOf(StandVeranderd);
    expect(oudScherm).toMatchObject(VERANDERD);
    expect(o.opslag.aanbiedingen).toHaveLength(1);

    // 4.
    const opnieuw = await o.voorbereiden.aanbieden(FATIMA, 'M-1', { ...V1, aanbod: NOORD });
    expect(opnieuw).toMatchObject({ stand: 'wacht op toets', concept: { versie: 2 } });
    const V2 = { versie: 2, verslagversie: 1 };
    expect(await o.besluiten.inzien(TOETSER, 'A-1')).toMatchObject({ aanbod: NOORD });
    await o.besluiten.keurGoed(TOETSER, 'A-1', V2);
    await o.vaststellen.stelVast(BESLUITVORMER, 'A-1', V2);
    expect(o.gevolgen()).toEqual(BEKENDGEMAAKT);
    expect(o.opslag.toewijzingen).toMatchObject([{ aanbieder: 'aanbieder-noord', code: 'NH01' }]);
  });

  it('GC-266: een geplande wijziging raakt alleen hulp die daarna ingaat, en intrekken herstelt het', async () => {
    const [A1, A2] = [opzet('altijd'), opzet('altijd')];
    const eersteDag = kalenderdatum('2027-03-01');
    A2.opslag.aanvragen = A2.opslag.aanvragen.map((a) => ({ ...a, id: 'A-2' }));
    await A1.voorbereiden.opslaan(FATIMA, 'M-1', { ...CONCEPT, ingangsdatum: '2027-02-22' }, null);
    await A2.voorbereiden.opslaan(FATIMA, 'M-1', { ...CONCEPT, ingangsdatum: '2027-03-15' }, null);
    for (const o of [A1, A2]) {
      await o.voorbereiden.aanbieden(FATIMA, 'M-1', V1);
      o.opslag.agbCodes.set('aanbieder-noord', '00000077');
      o.opslag.wijzigProduct('hulp-bij-het-huishouden', { aanbieder: 'aanbieder-noord', code: 'NH01' }, eersteDag);
    }
    // 1.
    expect(await A1.voorbereiden.inzien(FATIMA, 'M-1')).toMatchObject({ stand: 'wacht op toets', vervallenDoor: null });
    expect((await A1.besluiten.lijst(TOETSER)).besluiten).toMatchObject([{ aanvraag: 'A-1' }]);
    // 2.
    expect(await A2.voorbereiden.inzien(FATIMA, 'M-1')).toMatchObject({
      stand: 'aanbieding vervallen',
      vervallenDoor: 'aanbod veranderd',
      aanbod: { aanbieder: 'aanbieder-noord', code: 'NH01' },
    });
    expect((await A2.besluiten.lijst(TOETSER)).besluiten).toEqual([]);
    // 3.
    A2.opslag.trekProductIn('hulp-bij-het-huishouden', eersteDag);
    expect(await A2.voorbereiden.inzien(FATIMA, 'M-1')).toMatchObject({ stand: 'wacht op toets', vervallenDoor: null });
    expect((await A2.besluiten.lijst(TOETSER)).besluiten).toMatchObject([{ aanvraag: 'A-2' }]);
    // 4. Een voorziening waarvan het eerste product nog moet ingaan.
    const nieuw = opzet('altijd');
    nieuw.opslag.producten.set('hulp-bij-het-huishouden', [
      {
        volgnummer: 1,
        aanbieder: 'aanbieder-vlietdorp',
        categorie: '01',
        code: 'VH01',
        geldtVan: kalenderdatum('2027-04-01'),
        laatsteDag: null,
        ingetrokken: false,
      },
    ]);
    const concept = await nieuw.voorbereiden.opslaan(FATIMA, 'M-1', CONCEPT, null);
    expect(concept).toMatchObject({ eersteDag: '2027-04-01', aanbod: { code: 'VH01' } });
    const geweigerd = await fout(nieuw.voorbereiden.aanbieden(FATIMA, 'M-1', V1));
    expect(geweigerd).toBeInstanceOf(BeschikkingGeweigerd);
    expect(geweigerd).toMatchObject({ reden: 'product nog niet ingegaan' });
    expect(nieuw.opslag.aanbiedingen).toEqual([]);
  });

  it('GC-261: vastgesteld voor de post en daarna een andere aanbieder: de toewijzing gaat naar de aanbieder van het vaststellen', async () => {
    const o = opzet('altijd');
    await perPost(o);
    naarNoord(o);

    // 1.
    expect(await o.voorbereiden.inzien(FATIMA, 'M-1')).toMatchObject({
      stand: 'vastgesteld, nog te versturen',
      vervallenDoor: null,
      aanbod: VLIETDORP,
    });

    // 2.
    await o.perPost.legVerzendingVast(FATIMA, 'M-1', '2027-02-15');
    expect(o.opslag.toewijzingen).toMatchObject([{ aanbieder: 'aanbieder-vlietdorp', categorie: '01', code: 'VH01' }]);
    expect(o.opslag.uitgaand.map((b): unknown => JSON.parse(b.inhoud))).toMatchObject([
      { ontvanger: '00000001', product: { code: 'VH01' } },
    ]);
    expect(await o.voorbereiden.inzien(FATIMA, 'M-1')).toMatchObject({ stand: 'bekendgemaakt', aanbod: VLIETDORP });

    // 3. Van vóór migratie 0118: niet bekend wat er gold.
    const oud = opzet('altijd');
    await perPost(oud);
    oud.opslag.aanbiedingen = oud.opslag.aanbiedingen.map((a) => ({ ...a, aanbod: null }));
    naarNoord(oud);
    await oud.perPost.legVerzendingVast(FATIMA, 'M-1', '2027-02-15');
    expect(oud.opslag.toewijzingen).toMatchObject([{ aanbieder: 'aanbieder-noord', code: 'NH01' }]);
  });

  it.each([
    ['een andere aanbieder', { aanbieder: 'aanbieder-noord' }],
    ['een andere productcategorie', { categorie: '02' }],
    ['een andere productcode', { code: 'VH02' }],
  ])('%s, terwijl het op de toets wacht: goedkeuren en terugsturen kunnen niet meer', async (_naam, anders) => {
    const o = opzet('altijd');
    await aangeboden(o);
    o.opslag.wijzigProduct(HULP, anders);
    expect(await fout(o.besluiten.keurGoed(TOETSER, 'A-1', V1))).toMatchObject(VERANDERD);
    expect(await fout(o.besluiten.stuurTerug(TOETSER, 'A-1', { ...V1, reden: 'Synthetisch' }))).toMatchObject(
      VERANDERD,
    );
    expect(o.opslag.toetsen).toEqual([]);
  });

  it('zet de gemeente het product terug voordat er opnieuw is aangeboden, dan geldt de aanbieding weer', async () => {
    const o = opzet('altijd');
    await goedgekeurd(o);
    naarNoord(o);
    o.opslag.wijzigProduct(HULP, VLIETDORP);
    await o.vaststellen.stelVast(BESLUITVORMER, 'A-1', V1);
    expect(o.gevolgen()).toEqual(BEKENDGEMAAKT);
  });

  it('een aanbieding van vóór migratie 0118 vervalt niet door een andere aanbieder, en volgt het aanbod van nu', async () => {
    const o = opzet('altijd');
    await goedgekeurd(o);
    o.opslag.aanbiedingen = o.opslag.aanbiedingen.map((a) => ({ ...a, aanbod: null }));
    naarNoord(o);
    expect(await o.besluiten.inzien(BESLUITVORMER, 'A-1')).toMatchObject({ aanbod: NOORD });
    await o.vaststellen.stelVast(BESLUITVORMER, 'A-1', V1);
    expect(o.opslag.toewijzingen).toMatchObject([{ aanbieder: 'aanbieder-noord' }]);
  });

  it('een andere productcode die ook nog vóór de ingangsdatum stopt, heet een gestopt product', async () => {
    const o = opzet('altijd');
    await goedgekeurd(o);
    naarNoord(o);
    o.opslag.stopProduct(HULP, kalenderdatum('2027-02-28'));
    expect(await fout(o.vaststellen.stelVast(BESLUITVORMER, 'A-1', V1))).toMatchObject({ reden: 'product beëindigd' });
  });

  it('ook de eerste keer aanbieden kan niet met een aanbieder die er niet meer is; zonder aanbod in de vraag wordt het niet vergeleken', async () => {
    const o = opzet('altijd');
    await o.voorbereiden.opslaan(FATIMA, 'M-1', CONCEPT, null);
    naarNoord(o);
    expect(await fout(o.voorbereiden.aanbieden(FATIMA, 'M-1', { ...V1, aanbod: VLIETDORP }))).toMatchObject(VERANDERD);
    expect(o.opslag.aanbiedingen).toEqual([]);
    expect(await o.voorbereiden.aanbieden(FATIMA, 'M-1', V1)).toMatchObject({ stand: 'wacht op toets', aanbod: NOORD });
  });

  it('zonder product bij de voorziening is er geen aanbod om te tonen', async () => {
    const o = opzet('altijd');
    o.opslag.producten.clear();
    expect(await o.voorbereiden.inzien(FATIMA, 'M-1')).toMatchObject({ aanbod: null });
  });
});
