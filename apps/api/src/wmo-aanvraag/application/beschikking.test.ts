import { describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { MeldingNietGevonden } from '../../wmo-melding/application/melding-inzien.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { BESCHIKKING_CONSULENT_VELDEN, BeschikkingVoorbereiden } from './beschikking-voorbereiden.js';
import { BESLUIT_IN_DE_LIJST_VELDEN, BESLUIT_VELDEN, Besluiten } from './besluiten.js';
import { BeschikkingGeweigerd, GeenRol, StandVeranderd } from './dossier.js';
import { GeheugenAanvraagopslag } from './geheugen-aanvraagopslag.testhulp.js';
import { BERICHT_PAST } from './vaststellen.testhulp.js';
import { ZAAKKOP_VELDEN } from '../../wmo-melding/application/zaakkop.js';

// Concept-cases GC-144 tot en met GC-150 (docs/context/wmo-aanvraag/golden-cases/): de conceptbeschikking voorbereiden
// en aanbieden (R-028), toetsen en terugsturen (R-029), en de lijst Besluiten (PL6). Vaststellen en bekendmaken
// (R-030) staat in vaststellen.test.ts. Gemeente Vlietdorp (toets `altijd`) tenzij anders gezegd; ID's synthetisch [A]. M-1 is
// van P-1, toegewezen aan C-15 (Fatima); aanvraag A-1 van 2027-02-08 voor hulp bij het huishouden; verslag V-1
// versie 1 is verstrekt op 2027-02-01.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp', 'heuvelstad']);
const FATIMA = { id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] };
const DAAN = { id: 'C-16', gemeente: vlietdorp, rollen: ['consulent'] };
const TARA = { id: 'T-1', gemeente: vlietdorp, rollen: ['teamleider', 'toetser', 'besluitvormer'] };
const NU = '2027-02-09T09:00:00.000Z';
const MOTIVERING = 'Synthetische motivering: uit het onderzoek volgt dat ondersteuning bij het huishouden nodig is.';
const CONCEPT = {
  motivering: MOTIVERING,
  ingangsdatum: '2027-03-01',
  einddatum: '2027-08-31',
  omvang: { volume: 3, eenheid: 'uur', frequentie: 'per week' },
};
const HULPVRAAG = 'Synthetische hulpvraag die de toetser niet ziet';
const WERKAANTEKENING = 'Synthetische werkaantekening die de toetser niet ziet';

function opzet(toets: 'altijd' | 'nooit' = 'altijd') {
  const opslag = new GeheugenAanvraagopslag();
  opslag.instelling = {
    toets,
    functie: 'teammanager Wmo',
    mandaatbesluit: 'Mandaatbesluit 2026 (synthetisch)',
    gemeentecode: '0518',
    voorbereiderMagVaststellen: false,
  };
  opslag.meldingen = [
    {
      id: 'M-1',
      zaaknummer: '2027-000001',
      meldingsdatum: '2027-01-11',
      toegewezenAan: 'C-15',
      status: 'in behandeling',
      team: 'T-V1',
      eersteVerstrekking: '2027-02-01T09:00:00.000Z',
      // Een opslag die per ongeluk meer meegeeft, mag niets doorgeven: de hulpvraag, een document (GC-150: een
      // medisch advies dat niet is vrijgegeven) en een werkaantekening.
      ...{ hulpvraag: HULPVRAAG, documenten: ['DOC-1'], werkaantekening: WERKAANTEKENING },
    },
    {
      id: 'M-2',
      zaaknummer: '2027-000002',
      meldingsdatum: '2027-01-18',
      toegewezenAan: 'C-15',
      status: 'in behandeling',
      team: 'T-V1',
      eersteVerstrekking: null,
    },
  ];
  opslag.cliënten.set('M-1', 'P-1');
  opslag.personen.set('P-1', { voornamen: 'Kees', achternaam: 'de Hoop', geboortedatum: '1967-04-19' });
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
  opslag.verslagen.set('M-1', {
    verslag: 'V-1',
    versie: 1,
    verstrektOp: '2027-02-01T09:00:00.000Z',
    onderwerpen: [
      { letter: 'a', inhoud: 'Synthetisch: onderwerp a', nietVanToepassingReden: null, herkomst: 'gesprek' },
      { letter: 'b', inhoud: null, nietVanToepassingReden: 'Synthetisch: niet van toepassing', herkomst: null },
    ],
  });
  const klok = { nu: NU };
  return {
    opslag,
    klok,
    voorbereiden: new BeschikkingVoorbereiden(opslag, () => klok.nu, BERICHT_PAST),
    besluiten: new Besluiten(opslag, () => klok.nu),
    audit: () =>
      opslag.audit.map(
        (a) => `${a.regel.actor}: ${a.regel.handeling} ${a.regel.objecttype} ${a.regel.objectId} (${a.regel.doel})`,
      ),
    /** De auditregels als velden, voor de tests met een GC-nummer: die noemen elke verwachte waarde letterlijk. */
    regels: () => opslag.audit.map((a) => a.regel),
  };
}

const fout = async (belofte: Promise<unknown>): Promise<unknown> =>
  belofte.then(
    () => undefined,
    (f: unknown) => f,
  );

/** Fatima slaat het volledige concept op en biedt versie 1 aan. */
async function aangeboden(o: ReturnType<typeof opzet>, wie = FATIMA) {
  await o.voorbereiden.opslaan(wie, 'M-1', CONCEPT, null);
  return o.voorbereiden.aanbieden(wie, 'M-1', { versie: 1, verslagversie: 1 });
}

describe('R-028 de conceptbeschikking voorbereiden', () => {
  it('zonder aanvraag: alleen de lijst met voorzieningen, op naam; een auditregel op de melding', async () => {
    const o = opzet();

    const beeld = await o.voorbereiden.inzien(FATIMA, 'M-2');

    expect(beeld).toEqual({
      zaaknummer: '2027-000002',
      cliënt: { naam: null, geboortedatum: null },
      aanvraag: null,
      voorzieningen: [
        { id: 'begeleiding', naam: 'begeleiding' },
        { id: 'hulp-bij-het-huishouden', naam: 'hulp bij het huishouden' },
      ],
      zaakkop: {
        status: 'in behandeling',
        termijn: 'onderzoekstermijn',
        termijnstatus: 'ruim',
        resterendeDagen: 20,
      },
    });
    expect(o.audit()).toEqual(['C-15: raadplegen melding M-2 (besluit voorbereiden)']);
  });

  it('met een aanvraag en nog geen concept: de aanvraag, de beslistermijn en de vaste blokken', async () => {
    const o = opzet();

    const beeld = await o.voorbereiden.inzien(FATIMA, 'M-1');

    expect(beeld).toMatchObject({
      cliënt: { naam: 'Kees de Hoop', geboortedatum: '1967-04-19' },
      aanvraag: {
        id: 'A-1',
        melding: 'M-1',
        aanvraagdatum: '2027-02-08',
        weg: 'portaal',
        voorziening: { naam: 'hulp bij het huishouden' },
        beslistermijn: { einddatum: '2027-02-22' },
      },
      toets: 'altijd',
      stand: null,
      vast: {
        wettelijkVoorschrift: 'Wmo 2015, art. 2.3.5',
        namens: 'namens het college van burgemeester en wethouders van Vlietdorp, teammanager Wmo',
        verslag: { versie: 1, verstrektOp: '2027-02-01T09:00:00.000Z' },
      },
      concept: null,
      teruggestuurd: null,
      zaakkop: { status: 'in behandeling', termijn: 'beslistermijn' },
    });
    expect(o.audit()).toEqual(['C-15: raadplegen beschikking A-1 (besluit voorbereiden)']);
  });

  it('alleen de vaste velden, ook genest; niets van de melding of van wie opsloeg', async () => {
    const o = opzet();
    await aangeboden(o);
    await o.besluiten.stuurTerug(TARA, 'A-1', {
      versie: 1,
      verslagversie: 1,
      reden: 'Synthetisch: de einddatum ontbreekt',
    });

    const beeld = await o.voorbereiden.inzien(FATIMA, 'M-1');

    if (beeld.aanvraag === null || beeld.concept === null || beeld.teruggestuurd === null) throw new Error('leeg');
    const sleutels = (o: object) => Object.keys(o).sort();
    expect(sleutels(beeld)).toEqual([...BESCHIKKING_CONSULENT_VELDEN.beschikking, 'zaakkop'].sort());
    expect(sleutels(beeld.zaakkop)).toEqual([...ZAAKKOP_VELDEN].sort());
    expect(sleutels(beeld.aanvraag)).toEqual([...BESCHIKKING_CONSULENT_VELDEN.aanvraag].sort());
    expect(sleutels(beeld.concept)).toEqual([...BESCHIKKING_CONSULENT_VELDEN.concept].sort());
    expect(sleutels(beeld.teruggestuurd)).toEqual([...BESCHIKKING_CONSULENT_VELDEN.teruggestuurd].sort());
    expect(JSON.stringify(beeld)).not.toMatch(/C-15|T-1|P-1|hulpvraag/);
  });

  it('GC-146: opslaan mag onvolledig; de stand is concept en het beeld noemt wat ontbreekt', async () => {
    const o = opzet();

    const beeld = await o.voorbereiden.opslaan(FATIMA, 'M-1', { ...CONCEPT, motivering: '  ' }, null);

    expect(beeld).toMatchObject({
      stand: 'concept',
      concept: { versie: 1, motivering: null, ontbreekt: ['motivering'] },
    });
    expect(o.opslag.versies).toHaveLength(1);
    expect(o.audit()).toEqual(['C-15: beschikking voorbereiden beschikking A-1 (besluit voorbereiden)']);
  });

  it('aanbieden zonder motivering: 422 met wat ontbreekt, een auditregel, niets aangeboden (GC-146)', async () => {
    const o = opzet();
    await o.voorbereiden.opslaan(FATIMA, 'M-1', { ...CONCEPT, motivering: '' }, null);

    const f = await fout(o.voorbereiden.aanbieden(FATIMA, 'M-1', { versie: 1, verslagversie: 1 }));

    expect(f).toBeInstanceOf(BeschikkingGeweigerd);
    expect(f).toMatchObject({ reden: 'onvolledig', ontbreekt: ['motivering'] });
    expect(o.opslag.aanbiedingen).toEqual([]);
    expect(o.audit().at(-1)).toBe('C-15: beschikking voorbereiden geweigerd beschikking A-1 (besluit voorbereiden)');
  });

  it('elke keer opslaan met andere inhoud geeft een nieuwe versie; dezelfde inhoud niet (ADR-0037, optie 2A)', async () => {
    const o = opzet();
    await o.voorbereiden.opslaan(FATIMA, 'M-1', CONCEPT, null);
    await o.voorbereiden.opslaan(FATIMA, 'M-1', CONCEPT, 1);
    const beeld = await o.voorbereiden.opslaan(FATIMA, 'M-1', { ...CONCEPT, einddatum: '2027-09-30' }, 1);

    expect(o.opslag.versies.map((v) => v.volgnummer)).toEqual([1, 2]);
    expect(beeld).toMatchObject({ concept: { versie: 2, einddatum: '2027-09-30' } });
    expect(o.opslag.versies[0]).toMatchObject({ einddatum: '2027-08-31', opgeslagenDoor: 'C-15', opgeslagenOp: NU });
  });

  it('een fout in de vorm: 422 met de reden, geen versie', async () => {
    const o = opzet();

    const f = await fout(o.voorbereiden.opslaan(FATIMA, 'M-1', { ...CONCEPT, einddatum: '2027-02-28' }, null));

    expect(f).toMatchObject({ reden: 'einddatum voor de ingangsdatum' });
    expect(o.opslag.versies).toEqual([]);
  });

  it('R-031: de eenheid en de frequentie buiten de lijst van de standaard: 422, geen versie', async () => {
    const o = opzet();

    expect(
      await fout(
        o.voorbereiden.opslaan(FATIMA, 'M-1', { ...CONCEPT, omvang: { ...CONCEPT.omvang, eenheid: 'uren' } }, null),
      ),
    ).toMatchObject({ reden: 'eenheid staat niet in de lijst' });
    expect(
      await fout(
        o.voorbereiden.opslaan(
          FATIMA,
          'M-1',
          { ...CONCEPT, omvang: { ...CONCEPT.omvang, frequentie: 'wekelijks' } },
          null,
        ),
      ),
    ).toMatchObject({ reden: 'frequentie staat niet in de lijst' });
    expect(o.opslag.versies).toEqual([]);
  });

  it('niet via het berichtenverkeer met een reden: een eigen auditregel, zonder de reden; het beeld toont haar (GC-160)', async () => {
    const o = opzet();
    const REDEN = 'Synthetische reden: veiligheid van de cliënt.';

    const beeld = await o.voorbereiden.opslaan(
      FATIMA,
      'M-1',
      {
        ...CONCEPT,
        nietViaBerichtenverkeer: true,
        redenNietViaBerichtenverkeer: REDEN,
      },
      null,
    );

    expect(beeld).toMatchObject({ concept: { versie: 1, redenNietViaBerichtenverkeer: REDEN, ontbreekt: [] } });
    expect(o.opslag.versies).toMatchObject([{ volgnummer: 1, redenNietViaBerichtenverkeer: REDEN }]);
    expect(o.audit()).toEqual([
      'C-15: niet via het berichtenverkeer beschikking A-1 (besluit voorbereiden)',
      'C-15: beschikking voorbereiden beschikking A-1 (besluit voorbereiden)',
    ]);
    expect(JSON.stringify(o.opslag.audit)).not.toContain('veiligheid');

    // Een andere wijziging met dezelfde reden schrijft die regel niet nog eens; het vinkje weghalen ook niet.
    o.opslag.audit = [];
    await o.voorbereiden.opslaan(
      FATIMA,
      'M-1',
      {
        ...CONCEPT,
        einddatum: '2027-09-30',
        nietViaBerichtenverkeer: true,
        redenNietViaBerichtenverkeer: REDEN,
      },
      1,
    );
    const zonder = await o.voorbereiden.opslaan(FATIMA, 'M-1', { ...CONCEPT, einddatum: '2027-09-30' }, 2);
    expect(zonder).toMatchObject({ concept: { versie: 3, redenNietViaBerichtenverkeer: null } });
    expect(o.audit()).toEqual([
      'C-15: beschikking voorbereiden beschikking A-1 (besluit voorbereiden)',
      'C-15: beschikking voorbereiden beschikking A-1 (besluit voorbereiden)',
    ]);
  });

  it('niet via het berichtenverkeer zonder reden: 422, er verandert niets, één auditregel van de weigering (GC-160)', async () => {
    const o = opzet();

    const f = await fout(o.voorbereiden.opslaan(FATIMA, 'M-1', { ...CONCEPT, nietViaBerichtenverkeer: true }, null));

    expect(f).toBeInstanceOf(BeschikkingGeweigerd);
    expect(f).toMatchObject({ reden: 'reden niet via het berichtenverkeer ontbreekt' });
    expect(o.opslag.versies).toEqual([]);
    expect(o.audit()).toEqual(['C-15: beschikking voorbereiden geweigerd beschikking A-1 (besluit voorbereiden)']);
  });

  it('zonder aanvraag: opslaan geweigerd met 422, een auditregel op de melding', async () => {
    const o = opzet();

    const f = await fout(o.voorbereiden.opslaan(FATIMA, 'M-2', CONCEPT, null));

    expect(f).toMatchObject({ reden: 'geen aanvraag' });
    expect(o.audit()).toEqual(['C-15: beschikking voorbereiden geweigerd melding M-2 (besluit voorbereiden)']);
  });

  it.each([
    ['een consulent zonder toewijzing', DAAN],
    ['de teamleider, toetser en besluitvormer', TARA],
  ])('%s: niet gevonden bij inzien, opslaan en aanbieden, elk met een auditregel', async (_naam, wie) => {
    const o = opzet();
    await o.voorbereiden.opslaan(FATIMA, 'M-1', CONCEPT, null);
    o.opslag.audit = [];

    expect(await fout(o.voorbereiden.inzien(wie, 'M-1'))).toBeInstanceOf(MeldingNietGevonden);
    expect(await fout(o.voorbereiden.opslaan(wie, 'M-1', CONCEPT, null))).toBeInstanceOf(MeldingNietGevonden);
    expect(await fout(o.voorbereiden.aanbieden(wie, 'M-1', { versie: 1, verslagversie: 1 }))).toBeInstanceOf(
      MeldingNietGevonden,
    );

    expect(o.opslag.versies).toHaveLength(1);
    expect(o.opslag.aanbiedingen).toEqual([]);
    expect(o.opslag.audit.map((a) => `${a.regel.handeling} ${a.regel.objecttype}`)).toEqual([
      'raadplegen geweigerd melding',
      'beschikking voorbereiden geweigerd melding',
      'beschikking voorbereiden geweigerd melding',
    ]);
    expect(o.opslag.audit.every((a) => a.gemeente === wie.gemeente && a.regel.actor === wie.id)).toBe(true);
  });

  it('aanbieden van een oudere versie dan de laatste: 409 concept veranderd', async () => {
    const o = opzet();
    await o.voorbereiden.opslaan(FATIMA, 'M-1', CONCEPT, null);
    await o.voorbereiden.opslaan(FATIMA, 'M-1', { ...CONCEPT, einddatum: '2027-09-30' }, 1);

    const f = await fout(o.voorbereiden.aanbieden(FATIMA, 'M-1', { versie: 1, verslagversie: 1 }));

    expect(f).toBeInstanceOf(StandVeranderd);
    expect(f).toMatchObject({ reden: 'concept veranderd' });
    expect(o.opslag.aanbiedingen).toEqual([]);
  });

  it('twee keer aanbieden: de tweede 409 al aangeboden', async () => {
    const o = opzet();
    await aangeboden(o);

    expect(await fout(o.voorbereiden.aanbieden(FATIMA, 'M-1', { versie: 1, verslagversie: 1 }))).toMatchObject({
      reden: 'al aangeboden',
    });
    expect(o.opslag.aanbiedingen).toHaveLength(1);
  });

  it('de melding is bezet: MeldingBezet met de auditregel beschikking voorbereiden bezet, niets geschreven', async () => {
    const o = opzet();
    o.opslag.bezet.add('M-1');

    expect(await fout(o.voorbereiden.opslaan(FATIMA, 'M-1', CONCEPT, null))).toBeInstanceOf(MeldingBezet);

    expect(o.opslag.versies).toEqual([]);
    expect(o.audit()).toEqual(['C-15: beschikking voorbereiden bezet melding M-1 (besluit voorbereiden)']);
  });
});

describe('R-029 aanbieden, toetsen en terugsturen', () => {
  it('na het aanbieden in Vlietdorp wacht de beschikking op de toets; na goedkeuren op vaststellen (GC-144)', async () => {
    const o = opzet();

    const naAanbieden = await aangeboden(o);
    const naToets = await o.besluiten.keurGoed(TARA, 'A-1', { versie: 1, verslagversie: 1 });

    expect(naAanbieden.aanvraag && naAanbieden.stand).toBe('wacht op toets');
    expect(naToets.stand).toBe('wacht op vaststellen');
    expect(o.opslag.toetsen).toEqual([
      { aanvraag: 'A-1', volgnummer: 1, uitkomst: 'goedgekeurd', reden: null, door: 'T-1', op: NU },
    ]);
    expect(o.audit()).toEqual([
      'C-15: beschikking voorbereiden beschikking A-1 (besluit voorbereiden)',
      'C-15: beschikking voorbereiden beschikking A-1 (besluit voorbereiden)',
      'T-1: toetsen beschikking A-1 (besluit toetsen)',
    ]);
  });

  it('in Heuvelstad wacht ze na het aanbieden meteen op vaststellen; toetsen wordt geweigerd met 422 (GC-145)', async () => {
    const o = opzet('nooit');
    const HANNA = { id: 'T-2', gemeente: vlietdorp, rollen: ['teamleider', 'toetser', 'besluitvormer'] };

    const naAanbieden = await aangeboden(o);
    const f = await fout(o.besluiten.keurGoed(HANNA, 'A-1', { versie: 1, verslagversie: 1 }));

    expect(naAanbieden.aanvraag && naAanbieden.stand).toBe('wacht op vaststellen');
    expect(f).toBeInstanceOf(BeschikkingGeweigerd);
    expect(f).toMatchObject({ reden: 'geen toets in deze gemeente' });
    expect(o.opslag.toetsen).toEqual([]);
    expect(o.audit().at(-1)).toBe('T-2: toetsen geweigerd beschikking A-1 (besluit toetsen)');
  });

  it('GC-147: wie voorbereidde, toetst de eigen zaak niet: 422 eigen zaak, één auditregel, de stand blijft', async () => {
    const o = opzet();
    const fatimaOokToetser = { ...FATIMA, rollen: ['consulent', 'toetser'] };
    await aangeboden(o, fatimaOokToetser);
    o.opslag.audit = [];

    const f = await fout(o.besluiten.keurGoed(fatimaOokToetser, 'A-1', { versie: 1, verslagversie: 1 }));

    expect(f).toMatchObject({ reden: 'eigen zaak' });
    expect(o.opslag.toetsen).toEqual([]);
    expect(o.regels()).toMatchObject([
      {
        actor: 'C-15',
        handeling: 'toetsen geweigerd',
        objecttype: 'beschikking',
        objectId: 'A-1',
        doel: 'besluit toetsen',
      },
    ]);
    expect(await o.voorbereiden.inzien(fatimaOokToetser, 'M-1')).toMatchObject({ stand: 'wacht op toets' });
  });

  it('GC-148: terugsturen met een reden; de consulent ziet haar, past aan, biedt opnieuw aan; de termijn blijft', async () => {
    const o = opzet();
    await aangeboden(o);
    o.opslag.audit = [];

    const terug = await o.besluiten.stuurTerug(TARA, 'A-1', {
      versie: 1,
      verslagversie: 1,
      reden: ' de einddatum ontbreekt in de motivering ',
    });
    const gezien = await o.voorbereiden.inzien(FATIMA, 'M-1');
    const aangepast = await o.voorbereiden.opslaan(
      FATIMA,
      'M-1',
      {
        ...CONCEPT,
        motivering: `${MOTIVERING} Tot en met 31 augustus 2027.`,
      },
      1,
    );
    const opnieuw = await o.voorbereiden.aanbieden(FATIMA, 'M-1', { versie: 2, verslagversie: 1 });
    const goed = await o.besluiten.keurGoed(TARA, 'A-1', { versie: 2, verslagversie: 1 });

    expect(terug.stand).toBe('teruggestuurd');
    expect(gezien).toMatchObject({
      stand: 'teruggestuurd',
      teruggestuurd: { reden: 'de einddatum ontbreekt in de motivering', op: NU },
    });
    // Een nieuwe versie is weer een concept; de reden blijft zichtbaar tot de volgende toets.
    expect(aangepast).toMatchObject({
      stand: 'concept',
      teruggestuurd: { reden: 'de einddatum ontbreekt in de motivering' },
    });
    expect(opnieuw).toMatchObject({ stand: 'wacht op toets' });
    expect(goed.stand).toBe('wacht op vaststellen');
    expect(goed.aanvraag.beslistermijn.einddatum).toBe('2027-02-22');
    expect(await o.voorbereiden.inzien(FATIMA, 'M-1')).toMatchObject({ teruggestuurd: null });
    // Opslaan en opnieuw aanbieden schrijven elk `beschikking voorbereiden` (ADR-0037, optie 6A).
    const voorbereiden = { actor: 'C-15', handeling: 'beschikking voorbereiden', doel: 'besluit voorbereiden' };
    expect(
      o
        .regels()
        .filter((r) => r.handeling !== 'raadplegen')
        .map(({ actor, handeling, doel }) => ({ actor, handeling, doel })),
    ).toEqual([
      { actor: 'T-1', handeling: 'terugsturen', doel: 'besluit toetsen' },
      voorbereiden,
      voorbereiden,
      { actor: 'T-1', handeling: 'toetsen', doel: 'besluit toetsen' },
    ]);
    for (const regel of o.regels()) expect(regel).toMatchObject({ objecttype: 'beschikking', objectId: 'A-1' });
  });

  it('GC-149: terugsturen zonder reden: 422, de stand blijft, één auditregel terugsturen geweigerd', async () => {
    const o = opzet();
    await aangeboden(o);
    o.opslag.audit = [];

    const f = await fout(o.besluiten.stuurTerug(TARA, 'A-1', { versie: 1, verslagversie: 1, reden: '   ' }));

    expect(f).toBeInstanceOf(BeschikkingGeweigerd);
    expect(o.opslag.toetsen).toEqual([]);
    expect(o.regels()).toMatchObject([
      {
        actor: 'T-1',
        handeling: 'terugsturen geweigerd',
        objecttype: 'beschikking',
        objectId: 'A-1',
        doel: 'besluit toetsen',
      },
    ]);
    expect(await o.voorbereiden.inzien(FATIMA, 'M-1')).toMatchObject({ stand: 'wacht op toets' });
  });

  it('verandert de consulent het concept na het goedkeuren, dan vervalt de goedkeuring', async () => {
    const o = opzet();
    await aangeboden(o);
    await o.besluiten.keurGoed(TARA, 'A-1', { versie: 1, verslagversie: 1 });

    const beeld = await o.voorbereiden.opslaan(FATIMA, 'M-1', { ...CONCEPT, einddatum: '2027-09-30' }, 1);

    expect(beeld).toMatchObject({ stand: 'concept', concept: { versie: 2 } });
    expect((await o.besluiten.lijst(TARA)).besluiten).toEqual([]);
  });

  it('de toets gaat over de versie die de toetser zag: een andere versie geeft 409', async () => {
    const o = opzet();
    await aangeboden(o);

    expect(await fout(o.besluiten.keurGoed(TARA, 'A-1', { versie: 2, verslagversie: 1 }))).toMatchObject({
      reden: 'concept veranderd',
    });
    expect(await fout(o.besluiten.keurGoed(TARA, 'A-1', {}))).toMatchObject({ reden: 'concept veranderd' });
    expect(o.opslag.toetsen).toEqual([]);
  });

  it('twee keer toetsen: de tweede 409, niet in deze stand', async () => {
    const o = opzet();
    await aangeboden(o);
    await o.besluiten.keurGoed(TARA, 'A-1', { versie: 1, verslagversie: 1 });

    const f = await fout(o.besluiten.stuurTerug(TARA, 'A-1', { versie: 1, verslagversie: 1, reden: 'Synthetisch' }));

    expect(f).toBeInstanceOf(StandVeranderd);
    expect(o.opslag.toetsen).toHaveLength(1);
    expect(o.audit().at(-1)).toBe('T-1: terugsturen geweigerd beschikking A-1 (besluit toetsen)');
  });

  it('zonder de rol toetser: 403 met een auditregel (ADR-0037, optie 3A), niets geschreven', async () => {
    const o = opzet();
    await aangeboden(o);
    o.opslag.audit = [];
    const alleenBesluitvormer = { id: 'T-9', gemeente: vlietdorp, rollen: ['teamleider', 'besluitvormer'] };

    expect(
      await fout(o.besluiten.keurGoed(alleenBesluitvormer, 'A-1', { versie: 1, verslagversie: 1 })),
    ).toBeInstanceOf(GeenRol);
    expect(await fout(o.besluiten.stuurTerug(DAAN, 'A-1', { versie: 1, verslagversie: 1, reden: 'x' }))).toBeInstanceOf(
      GeenRol,
    );

    expect(o.opslag.toetsen).toEqual([]);
    expect(o.audit()).toEqual([
      'T-9: toetsen geweigerd beschikking A-1 (besluit toetsen)',
      'C-16: terugsturen geweigerd beschikking A-1 (besluit toetsen)',
    ]);
  });

  it('een onbekende aanvraag: niet gevonden, met een auditregel', async () => {
    const o = opzet();

    expect(await fout(o.besluiten.keurGoed(TARA, 'A-9', { versie: 1, verslagversie: 1 }))).toBeInstanceOf(
      MeldingNietGevonden,
    );
    expect(o.audit()).toEqual(['T-1: toetsen geweigerd beschikking A-9 (besluit toetsen)']);
  });

  it('de melding is bezet: MeldingBezet met de auditregel toetsen bezet', async () => {
    const o = opzet();
    await aangeboden(o);
    o.opslag.audit = [];
    o.opslag.bezet.add('M-1');

    expect(await fout(o.besluiten.keurGoed(TARA, 'A-1', { versie: 1, verslagversie: 1 }))).toBeInstanceOf(MeldingBezet);
    expect(o.opslag.toetsen).toEqual([]);
    expect(o.audit()).toEqual(['T-1: toetsen bezet beschikking A-1 (besluit toetsen)']);
  });
});

describe('R-029 wat de toetser en de besluitvormer zien (PL6, GC-150)', () => {
  it('GC-150: de aanvraag, het verslag en het concept; niets anders; één auditregel met het doel besluit toetsen', async () => {
    const o = opzet();
    await aangeboden(o);
    o.opslag.audit = [];

    const besluit = await o.besluiten.inzien(TARA, 'A-1');

    expect(besluit).toMatchObject({
      aanvraag: { id: 'A-1', melding: 'M-1', voorziening: { naam: 'hulp bij het huishouden' } },
      stand: 'wacht op toets',
      concept: { versie: 1, motivering: MOTIVERING, ontbreekt: [] },
      verslag: { versie: 1, verstrektOp: '2027-02-01T09:00:00.000Z' },
      openCorrectieverzoeken: 0,
    });
    expect(besluit.verslag?.onderwerpen.map((x) => x.letter)).toEqual(['a', 'b']);
    const sleutels = (x: object) => Object.keys(x).sort();
    expect(sleutels(besluit)).toEqual([...BESLUIT_VELDEN.besluit].sort());
    // R-052 van wmo-melding: wie toetst of vaststelt, krijgt niet te zien van wie de zaak is.
    expect(JSON.stringify(besluit)).not.toMatch(/Kees|1967/);
    expect(sleutels(besluit.verslag ?? {})).toEqual([...BESLUIT_VELDEN.verslag].sort());
    for (const x of besluit.verslag?.onderwerpen ?? [])
      expect(sleutels(x)).toEqual([...BESLUIT_VELDEN.onderwerp].sort());
    // Het verslag dat ze ziet, is V-1 versie 1: de laatst verstrekte versie bij M-1.
    expect(o.opslag.verslagen.get('M-1')).toMatchObject({ verslag: 'V-1', versie: 1 });
    expect(JSON.stringify(besluit)).not.toMatch(/C-15|P-1|hulpvraag/);
    for (const verborgen of ['DOC-1', HULPVRAAG, WERKAANTEKENING])
      expect(JSON.stringify(besluit)).not.toContain(verborgen);
    expect(o.regels()).toMatchObject([
      { actor: 'T-1', handeling: 'raadplegen', objecttype: 'beschikking', objectId: 'A-1', doel: 'besluit toetsen' },
    ]);
  });

  it('GC-221: staat er een correctieverzoek open, dan zien de toetser en de besluitvormer hoeveel, zonder de tekst; het besluit kan door', async () => {
    const o = opzet();
    await aangeboden(o);
    o.opslag.openCorrectieverzoeken.set('M-1', 1);
    o.opslag.audit = [];

    // 1. De toetser ziet het aantal, met dezelfde ene auditregel als anders.
    const bijDeToets = await o.besluiten.inzien(TARA, 'A-1');
    expect(bijDeToets).toMatchObject({ stand: 'wacht op toets', openCorrectieverzoeken: 1 });
    expect(o.regels()).toMatchObject([{ handeling: 'raadplegen', objecttype: 'beschikking', objectId: 'A-1' }]);

    // 2. Goedkeuren kan, en de besluitvormer ziet het aantal ook.
    const goedgekeurd = await o.besluiten.keurGoed(TARA, 'A-1', { versie: 1, verslagversie: 1 });
    expect(goedgekeurd).toMatchObject({ stand: 'wacht op vaststellen', openCorrectieverzoeken: 1 });
  });

  it('na de goedkeuring opent de besluitvormer haar met het doel besluit nemen', async () => {
    const o = opzet();
    await aangeboden(o);
    await o.besluiten.keurGoed(TARA, 'A-1', { versie: 1, verslagversie: 1 });
    o.opslag.audit = [];

    expect((await o.besluiten.inzien(TARA, 'A-1')).stand).toBe('wacht op vaststellen');
    expect(o.audit()).toEqual(['T-1: raadplegen beschikking A-1 (besluit nemen)']);
  });

  it('een beschikking die niet wacht (nog een concept): niet gevonden, met een auditregel', async () => {
    const o = opzet();
    await o.voorbereiden.opslaan(FATIMA, 'M-1', CONCEPT, null);
    o.opslag.audit = [];

    expect(await fout(o.besluiten.inzien(TARA, 'A-1'))).toBeInstanceOf(MeldingNietGevonden);
    expect(o.audit()).toEqual(['T-1: raadplegen geweigerd beschikking A-1 (besluit toetsen)']);
  });

  it('alleen toetser: wat wacht op vaststellen is niet voor haar', async () => {
    const o = opzet();
    await aangeboden(o);
    await o.besluiten.keurGoed(TARA, 'A-1', { versie: 1, verslagversie: 1 });
    const alleenToetser = { id: 'T-8', gemeente: vlietdorp, rollen: ['toetser'] };

    expect(await fout(o.besluiten.inzien(alleenToetser, 'A-1'))).toBeInstanceOf(MeldingNietGevonden);
    expect((await o.besluiten.lijst(alleenToetser)).besluiten).toEqual([]);
  });

  it('de consulent van de melding heeft de rol niet: 403 met een auditregel', async () => {
    const o = opzet();
    await aangeboden(o);
    o.opslag.audit = [];

    expect(await fout(o.besluiten.inzien(FATIMA, 'A-1'))).toBeInstanceOf(GeenRol);
    expect(o.audit()).toEqual(['C-15: raadplegen geweigerd beschikking A-1 (besluit toetsen)']);
  });

  it('de lijst: wat wacht, met vaste velden zonder inhoud en een auditregel per zaak', async () => {
    const o = opzet();
    await aangeboden(o);
    o.opslag.audit = [];

    const { besluiten } = await o.besluiten.lijst(TARA);

    expect(besluiten).toEqual([
      {
        aanvraag: 'A-1',
        melding: 'M-1',
        zaaknummer: '2027-000001',
        voorziening: 'hulp bij het huishouden',
        uitersteDatum: '2027-02-22',
        stand: 'wacht op toets',
      },
    ]);
    expect(Object.keys(besluiten[0] ?? {}).sort()).toEqual([...BESLUIT_IN_DE_LIJST_VELDEN].sort());
    expect(o.audit()).toEqual(['T-1: raadplegen beschikking A-1 (besluit toetsen)']);
  });

  it('de lijst na de goedkeuring: wacht op vaststellen, met het doel besluit nemen', async () => {
    const o = opzet();
    await aangeboden(o);
    await o.besluiten.keurGoed(TARA, 'A-1', { versie: 1, verslagversie: 1 });
    o.opslag.audit = [];

    expect((await o.besluiten.lijst(TARA)).besluiten).toMatchObject([
      { aanvraag: 'A-1', stand: 'wacht op vaststellen' },
    ]);
    expect(o.audit()).toEqual(['T-1: raadplegen beschikking A-1 (besluit nemen)']);
  });

  it('de lijst: een concept, een teruggestuurde en een bekendgemaakte beschikking staan er niet in', async () => {
    const o = opzet();
    await o.voorbereiden.opslaan(FATIMA, 'M-1', CONCEPT, null);
    expect((await o.besluiten.lijst(TARA)).besluiten).toEqual([]);

    await o.voorbereiden.aanbieden(FATIMA, 'M-1', { versie: 1, verslagversie: 1 });
    await o.besluiten.stuurTerug(TARA, 'A-1', { versie: 1, verslagversie: 1, reden: 'Synthetisch' });
    expect((await o.besluiten.lijst(TARA)).besluiten).toEqual([]);

    // Bekendgemaakt (R-030; de handeling zelf staat in vaststellen.test.ts).
    o.opslag.beschikkingen.push({ aanvraag: 'A-1' } as (typeof o.opslag.beschikkingen)[number]);
    expect((await o.besluiten.lijst(TARA)).besluiten).toEqual([]);
  });

  it('de lijst zonder de rol toetser of besluitvormer: GeenRol, zonder auditregel', async () => {
    const o = opzet();
    await aangeboden(o);
    o.opslag.audit = [];

    expect(await fout(o.besluiten.lijst(FATIMA))).toBeInstanceOf(GeenRol);
    expect(o.audit()).toEqual([]);
  });
});
