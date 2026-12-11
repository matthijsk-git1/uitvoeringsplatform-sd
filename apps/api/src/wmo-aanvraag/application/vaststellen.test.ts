import { describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { MeldingBezet } from '../../wmo-melding/application/melding-bezet.js';
import { MeldingNietGevonden } from '../../wmo-melding/application/melding-inzien.js';
import { kalenderdatum } from '../../wmo-melding/domain/kalenderdatum.js';
import { BESCHIKKINGTEKST_VELDEN } from '../domain/beschikking.js';
import { BeschikkingVoorbereiden } from './beschikking-voorbereiden.js';
import { Besluiten } from './besluiten.js';
import { BeschikkingGeweigerd, GeenRol, StandVeranderd } from './dossier.js';
import { GeheugenAanvraagopslag } from './geheugen-aanvraagopslag.testhulp.js';
import { BEKENDGEMAAKT_VELDEN, BeschikkingVaststellen } from './vaststellen.js';

// Concept-cases V-E16, V-E17, V-E18 en V-E23 tot en met V-E28 (docs/context/wmo-aanvraag/wacht-op-plan/): vaststellen
// en bekendmaken (R-030). Gemeente Vlietdorp (toets `altijd`) tenzij anders gezegd; ID's synthetisch [A]. M-1 is van
// Kees (P-1), toegewezen aan C-15 (Fatima); aanvraag A-1 van 2027-02-08 voor hulp bij het huishouden; verslag V-1
// versie 1 is verstrekt op 2027-02-01. Tara (T-1) is toetser en besluitvormer. De beschikking heeft geen eigen ID:
// het object in de audit is de aanvraag (BES-1 in de cases is hier A-1).
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp', 'heuvelstad']);
const FATIMA = { id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] };
const TARA = { id: 'T-1', gemeente: vlietdorp, rollen: ['teamleider', 'toetser', 'besluitvormer'] };
const ALLEEN_TOETSER = { id: 'T-2', gemeente: vlietdorp, rollen: ['toetser'] };
/** 2027-02-15 om 11:00 Nederlandse tijd (V-E23). */
const BEKENDMAKEN = '2027-02-15T10:00:00.000Z';
const MOTIVERING = 'Synthetische motivering: uit het onderzoek volgt dat ondersteuning bij het huishouden nodig is.';
const CONCEPT = {
  motivering: MOTIVERING,
  ingangsdatum: '2027-03-01',
  einddatum: '2027-08-31',
  omvang: { volume: 3, eenheid: 'uur', frequentie: 'per week' },
};

function opzet(toets: 'altijd' | 'nooit' = 'altijd') {
  const opslag = new GeheugenAanvraagopslag();
  opslag.instelling = {
    toets,
    functie: 'teammanager Wmo',
    mandaatbesluit: 'Mandaatbesluit Vlietdorp 2026 (synthetisch)',
  };
  opslag.meldingen = [
    {
      id: 'M-1',
      meldingsdatum: '2027-01-11',
      toegewezenAan: 'C-15',
      status: 'in behandeling',
      team: 'T-V1',
      eersteVerstrekking: '2027-02-01T09:00:00.000Z',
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
  opslag.verslagen.set('M-1', { verslag: 'V-1', versie: 1, verstrektOp: '2027-02-01T09:00:00.000Z', onderwerpen: [] });
  const klok = { nu: '2027-02-09T09:00:00.000Z' };
  return {
    opslag,
    klok,
    voorbereiden: new BeschikkingVoorbereiden(opslag, () => klok.nu),
    besluiten: new Besluiten(opslag, () => klok.nu),
    vaststellen: new BeschikkingVaststellen(
      opslag,
      () => klok.nu,
      () => 'BER-2',
    ),
    audit: () =>
      opslag.audit.map(
        (a) => `${a.regel.actor}: ${a.regel.handeling} ${a.regel.objecttype} ${a.regel.objectId} (${a.regel.doel})`,
      ),
  };
}

const fout = async (belofte: Promise<unknown>): Promise<unknown> =>
  belofte.then(
    () => undefined,
    (f: unknown) => f,
  );

/** Fatima biedt versie 1 aan en (waar de gemeente toetst) Tara keurt goed; daarna is het de dag van bekendmaken. */
async function klaarVoorVaststellen(o: ReturnType<typeof opzet>, concept: object = CONCEPT) {
  await o.voorbereiden.opslaan(FATIMA, 'M-1', concept);
  await o.voorbereiden.aanbieden(FATIMA, 'M-1', { versie: 1 });
  if (o.opslag.instelling?.toets === 'altijd') await o.besluiten.keurGoed(ALLEEN_TOETSER, 'A-1', { versie: 1 });
  o.opslag.audit = [];
  o.klok.nu = BEKENDMAKEN;
}

describe('R-030 vaststellen en bekendmaken', () => {
  it('V-E23: de beschikking ligt vast met de dagtekening, het bericht ontstaat, de melding is afgerond, één auditregel', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o);

    const antwoord = await o.vaststellen.stelVast(TARA, 'A-1', { versie: 1 });

    // 1. De beschikking met dagtekening 2027-02-15 en stand `bekendgemaakt`.
    expect(antwoord).toEqual({
      aanvraag: 'A-1',
      melding: 'M-1',
      stand: 'bekendgemaakt',
      dagtekening: '2027-02-15',
      bekendgemaaktOp: BEKENDMAKEN,
      uitersteDatum: '2027-02-22',
      binnenBeslistermijn: true,
    });
    expect(Object.keys(antwoord).sort()).toEqual([...BEKENDGEMAAKT_VELDEN].sort());
    expect(o.opslag.beschikkingen).toMatchObject([
      {
        aanvraag: 'A-1',
        volgnummer: 1,
        sjabloonversie: '2026-12',
        toets: 'altijd',
        dagtekening: '2027-02-15',
        bekendgemaaktOp: BEKENDMAKEN,
        vastgesteldDoor: 'T-1',
      },
    ]);
    // 2. Het bericht voor P-1 met de volledige tekst, toegankelijk op het tijdstip van bekendmaken.
    expect(o.opslag.berichten).toHaveLength(1);
    expect(o.opslag.berichten[0]).toMatchObject({
      id: 'BER-2',
      persoon: 'P-1',
      melding: 'M-1',
      soort: 'beschikking',
      toegankelijkOp: BEKENDMAKEN,
      // 5. De laatste dag van de bezwaartermijn voor de kennisgeving [A].
      bezwaarTot: '2027-03-30',
      inhoud: {
        dagtekening: '2027-02-15',
        aanvraagdatum: '2027-02-08',
        voorziening: { naam: 'hulp bij het huishouden' },
        uitkomst: 'toekenning in natura',
        ingangsdatum: '2027-03-01',
        einddatum: '2027-08-31',
        omvang: { volume: 3, eenheid: 'uur', frequentie: 'per week' },
        motivering: MOTIVERING,
        bezwaarTot: '2027-03-30',
      },
    });
    // 3. De melding is afgerond.
    expect(o.opslag.meldingen.map((m) => m.status)).toEqual(['afgerond']);
    // 4. Precies één auditregel.
    expect(o.audit()).toEqual(['T-1: vaststellen en bekendmaken beschikking A-1 (besluit nemen)']);
  });

  it('V-E23: daarna staat ze niet meer in de lijst Besluiten en kan de consulent het concept niet meer veranderen', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o);
    await o.vaststellen.stelVast(TARA, 'A-1', { versie: 1 });

    expect((await o.besluiten.lijst(TARA)).besluiten).toEqual([]);
    expect(await o.voorbereiden.inzien(FATIMA, 'M-1')).toMatchObject({ stand: 'bekendgemaakt' });
    expect(await fout(o.voorbereiden.opslaan(FATIMA, 'M-1', { ...CONCEPT, motivering: 'Anders' }))).toBeInstanceOf(
      StandVeranderd,
    );
    expect(o.opslag.versies).toHaveLength(1);
  });

  it('een tweede keer vaststellen: al bekendgemaakt (409), geen tweede beschikking of bericht', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o);
    await o.vaststellen.stelVast(TARA, 'A-1', { versie: 1 });
    o.opslag.audit = [];

    const tweede = await fout(o.vaststellen.stelVast(TARA, 'A-1', { versie: 1 }));

    expect(tweede).toBeInstanceOf(StandVeranderd);
    expect(tweede).toMatchObject({ reden: 'al bekendgemaakt' });
    expect(o.opslag.beschikkingen).toHaveLength(1);
    expect(o.opslag.berichten).toHaveLength(1);
    expect(o.audit()).toEqual(['T-1: vaststellen en bekendmaken geweigerd beschikking A-1 (besluit nemen)']);
  });

  it('V-E16: in Vlietdorp zonder goedkeuring geweigerd (toets ontbreekt); na terugsturen ook', async () => {
    const o = opzet();
    await o.voorbereiden.opslaan(FATIMA, 'M-1', CONCEPT);
    await o.voorbereiden.aanbieden(FATIMA, 'M-1', { versie: 1 });
    o.opslag.audit = [];

    const zonderToets = await fout(o.vaststellen.stelVast(TARA, 'A-1', { versie: 1 }));
    expect(zonderToets).toBeInstanceOf(BeschikkingGeweigerd);
    expect(zonderToets).toMatchObject({ reden: 'toets ontbreekt' });

    await o.besluiten.stuurTerug(ALLEEN_TOETSER, 'A-1', { versie: 1, reden: 'Synthetisch: de motivering is te kort' });
    expect(await fout(o.vaststellen.stelVast(TARA, 'A-1', { versie: 1 }))).toMatchObject({ reden: 'teruggestuurd' });

    expect(o.opslag.beschikkingen).toEqual([]);
    expect(o.opslag.meldingen.map((m) => m.status)).toEqual(['in behandeling']);
  });

  it('R-029: na een goedkeuring is het concept veranderd: weer niet aangeboden, dus geweigerd', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o);
    await o.voorbereiden.opslaan(FATIMA, 'M-1', { ...CONCEPT, motivering: 'Synthetisch: aangepast na de toets' });
    o.opslag.audit = [];

    expect(await fout(o.vaststellen.stelVast(TARA, 'A-1', { versie: 2 }))).toMatchObject({ reden: 'niet aangeboden' });
    expect(o.audit()).toEqual(['T-1: vaststellen en bekendmaken geweigerd beschikking A-1 (besluit nemen)']);
  });

  it('zonder concept: niet aangeboden', async () => {
    const o = opzet();
    expect(await fout(o.vaststellen.stelVast(TARA, 'A-1', { versie: 1 }))).toMatchObject({ reden: 'niet aangeboden' });
  });

  it('een andere versie dan de besluitvormer zag: concept veranderd (409)', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o);

    const antwoord = await fout(o.vaststellen.stelVast(TARA, 'A-1', { versie: 2 }));

    expect(antwoord).toBeInstanceOf(StandVeranderd);
    expect(antwoord).toMatchObject({ reden: 'concept veranderd' });
    expect(await fout(o.vaststellen.stelVast(TARA, 'A-1', {}))).toBeInstanceOf(StandVeranderd);
    expect(o.opslag.beschikkingen).toEqual([]);
  });

  it('V-E17: in Heuvelstad (toets nooit) stelt de besluitvormer vast zonder toets; de beschikking bewaart de instelling', async () => {
    const o = opzet('nooit');
    await klaarVoorVaststellen(o);

    await o.vaststellen.stelVast(TARA, 'A-1', { versie: 1 });

    expect(o.opslag.toetsen).toEqual([]);
    expect(o.opslag.beschikkingen).toMatchObject([{ aanvraag: 'A-1', toets: 'nooit' }]);
    expect(o.audit()).toEqual(['T-1: vaststellen en bekendmaken beschikking A-1 (besluit nemen)']);
  });

  it('PL5: wie toetste, mag ook vaststellen', async () => {
    const o = opzet();
    await o.voorbereiden.opslaan(FATIMA, 'M-1', CONCEPT);
    await o.voorbereiden.aanbieden(FATIMA, 'M-1', { versie: 1 });
    await o.besluiten.keurGoed(TARA, 'A-1', { versie: 1 });
    o.klok.nu = BEKENDMAKEN;

    expect(await o.vaststellen.stelVast(TARA, 'A-1', { versie: 1 })).toMatchObject({ stand: 'bekendgemaakt' });
  });

  it('V-E18: zonder functie of mandaatbesluit in de configuratie geweigerd, met wat ontbreekt', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o);
    o.opslag.instelling = { toets: 'altijd', functie: null, mandaatbesluit: null };

    const antwoord = await fout(o.vaststellen.stelVast(TARA, 'A-1', { versie: 1 }));

    expect(antwoord).toBeInstanceOf(BeschikkingGeweigerd);
    expect(antwoord).toMatchObject({ reden: 'onvolledig', ontbreekt: ['functie', 'mandaatbesluit'] });
    expect(o.opslag.beschikkingen).toEqual([]);
    expect(o.audit()).toEqual(['T-1: vaststellen en bekendmaken geweigerd beschikking A-1 (besluit nemen)']);
  });

  it('V-E24: zonder instemming met het portaal geweigerd; niets verandert; daarna met instemming slaagt het', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o);
    o.opslag.instemmingen.clear();

    const antwoord = await fout(o.vaststellen.stelVast(TARA, 'A-1', { versie: 1 }));

    // 1. 422 met de reden.
    expect(antwoord).toBeInstanceOf(BeschikkingGeweigerd);
    expect(antwoord).toMatchObject({ reden: 'bekendmaken per post is nog niet mogelijk' });
    // 2. Geen bericht; de beschikking wacht op vaststellen en de melding blijft in behandeling.
    expect(o.opslag.berichten).toEqual([]);
    expect(o.opslag.beschikkingen).toEqual([]);
    expect(o.opslag.meldingen.map((m) => m.status)).toEqual(['in behandeling']);
    expect((await o.besluiten.lijst(TARA)).besluiten).toMatchObject([{ stand: 'wacht op vaststellen' }]);
    // 4. Precies één auditregel voor de weigering (de lijst hierboven schreef er daarna één voor de raadpleging).
    expect(o.audit()[0]).toBe('T-1: vaststellen en bekendmaken geweigerd beschikking A-1 (besluit nemen)');

    o.opslag.instemmingen.add('P-1');
    expect(await o.vaststellen.stelVast(TARA, 'A-1', { versie: 1 })).toMatchObject({ stand: 'bekendgemaakt' });
  });

  it('V-E25: zonder de rol besluitvormer geweigerd (GeenRol) met een auditregel; ook een toetser en een consulent', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o);

    expect(await fout(o.vaststellen.stelVast(FATIMA, 'A-1', { versie: 1 }))).toBeInstanceOf(GeenRol);
    expect(await fout(o.vaststellen.stelVast(ALLEEN_TOETSER, 'A-1', { versie: 1 }))).toBeInstanceOf(GeenRol);

    expect(o.opslag.beschikkingen).toEqual([]);
    expect(o.opslag.meldingen.map((m) => m.status)).toEqual(['in behandeling']);
    expect(o.audit()).toEqual([
      'C-15: vaststellen en bekendmaken geweigerd beschikking A-1 (besluit nemen)',
      'T-2: vaststellen en bekendmaken geweigerd beschikking A-1 (besluit nemen)',
    ]);
  });

  it('een onbekende aanvraag: niet gevonden, met een auditregel', async () => {
    const o = opzet();

    expect(await fout(o.vaststellen.stelVast(TARA, 'A-9', { versie: 1 }))).toBeInstanceOf(MeldingNietGevonden);
    expect(o.audit()).toEqual(['T-1: vaststellen en bekendmaken geweigerd beschikking A-9 (besluit nemen)']);
  });

  it('V-E26: bekendmaken op de laatste dag is binnen de termijn, de dag erna niet; beide slagen', async () => {
    const opDeLaatsteDag = opzet();
    await klaarVoorVaststellen(opDeLaatsteDag);
    opDeLaatsteDag.klok.nu = '2027-02-22T22:30:00.000Z'; // 23:30 Nederlandse tijd
    expect(await opDeLaatsteDag.vaststellen.stelVast(TARA, 'A-1', { versie: 1 })).toMatchObject({
      dagtekening: '2027-02-22',
      uitersteDatum: '2027-02-22',
      binnenBeslistermijn: true,
    });

    const eenDagLater = opzet();
    await klaarVoorVaststellen(eenDagLater);
    eenDagLater.klok.nu = '2027-02-22T23:30:00.000Z'; // 00:30 Nederlandse tijd op 23 februari
    expect(await eenDagLater.vaststellen.stelVast(TARA, 'A-1', { versie: 1 })).toMatchObject({
      dagtekening: '2027-02-23',
      uitersteDatum: '2027-02-22',
      binnenBeslistermijn: false,
    });
  });

  it('V-E28: de beschikking en het bericht noemen de functie en het college, en geen kenmerk van een medewerker', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o);

    await o.vaststellen.stelVast(TARA, 'A-1', { versie: 1 });

    const beschikking = o.opslag.beschikkingen[0];
    // 1. De ondertekening.
    expect(beschikking?.inhoud.namens).toBe(
      'namens het college van burgemeester en wethouders van Vlietdorp, teammanager Wmo',
    );
    expect(beschikking?.inhoud.mandaatbesluit).toBe('Mandaatbesluit Vlietdorp 2026 (synthetisch)');
    // 2. Geen ID van Tara, Fatima of de toetser in de tekst of het bericht; alleen de vaste velden.
    for (const tekst of [JSON.stringify(beschikking?.inhoud), JSON.stringify(o.opslag.berichten[0]?.inhoud)]) {
      expect(tekst).not.toMatch(/T-1|T-2|C-15|Tara|Fatima/);
    }
    expect(Object.keys(beschikking?.inhoud ?? {}).sort()).toEqual([...BESCHIKKINGTEKST_VELDEN].sort());
    expect(Object.keys((o.opslag.berichten[0]?.inhoud as object) ?? {}).sort()).toEqual(
      [...BESCHIKKINGTEKST_VELDEN, 'bezwaarTot'].sort(),
    );
    // 3. De auditregel noemt Tara wel.
    expect(o.opslag.audit.at(-1)?.regel.actor).toBe('T-1');
  });

  it('een bezette melding: MeldingBezet met de auditregel `... bezet`, niets geschreven (ADR-0033)', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o);
    o.opslag.bezet.add('M-1');

    expect(await fout(o.vaststellen.stelVast(TARA, 'A-1', { versie: 1 }))).toBeInstanceOf(MeldingBezet);
    expect(o.opslag.beschikkingen).toEqual([]);
    expect(o.audit()).toEqual(['T-1: vaststellen en bekendmaken bezet beschikking A-1 (besluit nemen)']);
  });

  it('twee keer tegelijk: één slaagt, de ander is al bekendgemaakt; één beschikking, één bericht', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o);

    const uitkomsten = await Promise.all([
      fout(o.vaststellen.stelVast(TARA, 'A-1', { versie: 1 })),
      fout(o.vaststellen.stelVast(TARA, 'A-1', { versie: 1 })),
    ]);

    expect(uitkomsten.filter((u) => u === undefined)).toHaveLength(1);
    expect(uitkomsten.filter((u) => u instanceof StandVeranderd)).toHaveLength(1);
    expect(o.opslag.beschikkingen).toHaveLength(1);
    expect(o.opslag.berichten).toHaveLength(1);
  });
});
