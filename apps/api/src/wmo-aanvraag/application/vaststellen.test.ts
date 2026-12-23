import { describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import type { BrpPersoon } from '../../personen/application/brp.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { TESTBSN_A, TESTBSN_B } from '../../testhulp/bsn.testhulp.js';
import type { AuditRegel } from '../../audit/audittrail.js';
import { type Bericht, Berichten } from '../../wmo-melding/application/berichten.js';
import { DoelNietToegestaan } from '../../autorisatie/domain/rol-doel.js';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { MeldingNietGevonden } from '../../wmo-melding/application/melding-inzien.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { bepaalLopendeTermijn } from '../../wmo-melding/domain/lopende-termijn.js';
import { BESCHIKKINGTEKST_VELDEN } from '../domain/beschikking.js';
import type { Toewijzingsbericht } from '../../berichtenverkeer/domain/toewijzingsbericht.js';
import { OngeldigBericht } from '../../berichtenverkeer/application/berichtenformaat.js';
import { KETENVERZENDER } from '../../berichtenverkeer/application/verzendproces.js';
import type { Berichtenformaat } from './berichtenformaat.js';
import { BeschikkingVoorbereiden } from './beschikking-voorbereiden.js';
import { Besluiten } from './besluiten.js';
import { BeschikkingGeweigerd, GeenRol, StandVeranderd } from './dossier.js';
import { GeheugenAanvraagopslag } from './geheugen-aanvraagopslag.testhulp.js';
import { BEKENDGEMAAKT_VELDEN, BeschikkingVaststellen } from './vaststellen.js';

// Concept-cases GC-144, GC-145, GC-146 en GC-151 tot en met GC-156 (docs/context/wmo-aanvraag/golden-cases/): vaststellen
// en bekendmaken (R-030). Gemeente Vlietdorp (toets `altijd`) tenzij anders gezegd; ID's synthetisch [A]. M-1 is van
// Kees (P-1), toegewezen aan C-15 (Fatima); aanvraag A-1 van 2027-02-08 voor hulp bij het huishouden; verslag V-1
// versie 1 is verstrekt op 2027-02-01. Tara (T-1) is toetser en besluitvormer. De beschikking heeft geen eigen ID:
// het object in de audit is de aanvraag (BES-1 in de cases is hier A-1).
// Voor de toewijzing (R-031; GC-158 tot en met GC-161): de BRP is hier een tabel met Kees erin. Het formaat is
// hier nagebootst (JSON); de echte XML tegen de XSD toetsen de unittests van de adapter en de integratietest.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp', 'heuvelstad']);
const FATIMA = { id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] };
const TARA = { id: 'T-1', gemeente: vlietdorp, rollen: ['teamleider', 'toetser', 'besluitvormer'] };
const ALLEEN_TOETSER = { id: 'T-2', gemeente: vlietdorp, rollen: ['toetser'] };
const ALLEEN_TEAMLEIDER = { id: 'T-3', gemeente: vlietdorp, rollen: ['teamleider'] };
/** 2027-02-15 om 11:00 Nederlandse tijd (GC-151). */
const BEKENDMAKEN = '2027-02-15T10:00:00.000Z';
const MOTIVERING = 'Synthetische motivering: uit het onderzoek volgt dat ondersteuning bij het huishouden nodig is.';
const CONCEPT = {
  motivering: MOTIVERING,
  ingangsdatum: '2027-03-01',
  einddatum: '2027-08-31',
  omvang: { volume: 3, eenheid: 'uur', frequentie: 'per week' },
};

/** Kees zoals de gesimuleerde BRP hem geeft (ADR-0025); hier een eigen tabel, want deze laag kent geen adapter. */
const KEES_IN_DE_BRP: BrpPersoon = {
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
};
const KEES = { ...KEES_IN_DE_BRP, bsn: TESTBSN_A };
const TOEWIJZEN = 'ketenverzender: toewijzen toewijzing TW-1 (levering door aanbieder)';

function opzet(toets: 'altijd' | 'nooit' = 'altijd') {
  const opslag = new GeheugenAanvraagopslag();
  opslag.bsns.set('P-1', KEES.bsn);
  const formaat = {
    weiger: false as boolean,
    gemaakt: [] as Toewijzingsbericht[],
    maakToewijzingsbericht(bericht: Toewijzingsbericht): string {
      if (this.weiger) throw new OngeldigBericht('toewijzingsbericht', [{ element: 'Straatnaam', fout: 'te lang' }]);
      this.gemaakt.push(bericht);
      return JSON.stringify(bericht);
    },
    leesRetourbericht(): never {
      throw new Error('niet in deze test');
    },
  } satisfies Berichtenformaat & { weiger: boolean; gemaakt: Toewijzingsbericht[] };
  const brp: { personen: Record<string, Record<string, BrpPersoon>> } = {
    personen: { vlietdorp: { [KEES.bsn]: KEES_IN_DE_BRP } },
  };
  let teller = 0;
  opslag.instelling = {
    toets,
    functie: 'teammanager Wmo',
    mandaatbesluit: 'Mandaatbesluit Vlietdorp 2026 (synthetisch)',
    gemeentecode: '0518',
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
    formaat,
    brp,
    voorbereiden: new BeschikkingVoorbereiden(opslag, () => klok.nu),
    besluiten: new Besluiten(opslag, () => klok.nu),
    // Het eerste ID is dat van het bericht voor de cliënt (BER-2), daarna TW-1 (de toewijzing) en UB-1 (het bericht).
    vaststellen: new BeschikkingVaststellen(
      opslag,
      () => klok.nu,
      () => ['BER-2', 'TW-1', 'UB-1'][teller++] ?? `ID-${teller}`,
      { bevraag: async (gemeente, bsn) => brp.personen[gemeente]?.[bsn] },
      formaat,
    ),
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

/** Fatima biedt versie 1 aan en (waar de gemeente toetst) Tara keurt goed; daarna is het de dag van bekendmaken. */
async function klaarVoorVaststellen(o: ReturnType<typeof opzet>, concept: object = CONCEPT) {
  await o.voorbereiden.opslaan(FATIMA, 'M-1', concept, null);
  await o.voorbereiden.aanbieden(FATIMA, 'M-1', { versie: 1, verslagversie: 1 });
  if (o.opslag.instelling?.toets === 'altijd')
    await o.besluiten.keurGoed(ALLEEN_TOETSER, 'A-1', { versie: 1, verslagversie: 1 });
  o.opslag.audit = [];
  o.klok.nu = BEKENDMAKEN;
}

describe('R-030 vaststellen en bekendmaken', () => {
  it('GC-151: de beschikking ligt vast met de dagtekening, het bericht ontstaat, de melding is afgerond, één auditregel', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o);

    const antwoord = await o.vaststellen.stelVast(TARA, 'A-1', { versie: 1, verslagversie: 1 });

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
    // 3. De melding is afgerond; een afgeronde melding staat niet meer in de werkvoorraad van C-15 (R-003).
    expect(o.opslag.meldingen).toMatchObject([{ id: 'M-1', status: 'afgerond', toegewezenAan: 'C-15' }]);
    // 4. Precies één auditregel van de besluitvormer; de systeemactor schrijft die van de toewijzing (R-031, GC-158).
    expect(o.regels()[0]).toMatchObject({
      actor: 'T-1',
      handeling: 'vaststellen en bekendmaken',
      objecttype: 'beschikking',
      objectId: 'A-1',
      doel: 'besluit nemen',
    });
    expect(o.audit()).toEqual(['T-1: vaststellen en bekendmaken beschikking A-1 (besluit nemen)', TOEWIJZEN]);
  });

  it('daarna staat ze niet meer in de lijst Besluiten en kan de consulent het concept niet meer veranderen (GC-151)', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o);
    await o.vaststellen.stelVast(TARA, 'A-1', { versie: 1, verslagversie: 1 });

    expect((await o.besluiten.lijst(TARA)).besluiten).toEqual([]);
    expect(await o.voorbereiden.inzien(FATIMA, 'M-1')).toMatchObject({ stand: 'bekendgemaakt' });
    expect(
      await fout(o.voorbereiden.opslaan(FATIMA, 'M-1', { ...CONCEPT, motivering: 'Anders' }, null)),
    ).toBeInstanceOf(StandVeranderd);
    expect(o.opslag.versies).toHaveLength(1);
  });

  it('een tweede keer vaststellen: al bekendgemaakt (409), geen tweede beschikking of bericht', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o);
    await o.vaststellen.stelVast(TARA, 'A-1', { versie: 1, verslagversie: 1 });
    o.opslag.audit = [];

    const tweede = await fout(o.vaststellen.stelVast(TARA, 'A-1', { versie: 1, verslagversie: 1 }));

    expect(tweede).toBeInstanceOf(StandVeranderd);
    expect(tweede).toMatchObject({ reden: 'al bekendgemaakt' });
    expect(o.opslag.beschikkingen).toHaveLength(1);
    expect(o.opslag.berichten).toHaveLength(1);
    expect(o.audit()).toEqual(['T-1: vaststellen en bekendmaken geweigerd beschikking A-1 (besluit nemen)']);
  });

  it('GC-144: in Vlietdorp gaat het concept naar de toets; zonder goedkeuring geweigerd, daarna slaagt het', async () => {
    const o = opzet();
    await o.voorbereiden.opslaan(FATIMA, 'M-1', CONCEPT, null);
    o.opslag.audit = [];

    // 1. Na het aanbieden wacht de beschikking op de toets.
    const naAanbieden = await o.voorbereiden.aanbieden(FATIMA, 'M-1', { versie: 1, verslagversie: 1 });
    expect(naAanbieden).toMatchObject({ stand: 'wacht op toets' });

    // 2. Vaststellen zonder toets: geweigerd, niets bekendgemaakt, de melding blijft in behandeling.
    const zonderToets = await fout(o.vaststellen.stelVast(TARA, 'A-1', { versie: 1, verslagversie: 1 }));
    expect(zonderToets).toBeInstanceOf(BeschikkingGeweigerd);
    expect(zonderToets).toMatchObject({ reden: 'toets ontbreekt' });
    expect(o.opslag.beschikkingen).toEqual([]);
    expect(o.opslag.berichten).toEqual([]);
    expect(o.opslag.meldingen).toMatchObject([{ id: 'M-1', status: 'in behandeling' }]);

    // 3. De audit: het aanbieden door de consulent en de weigering voor de besluitvormer, beide op de beschikking.
    expect(o.regels()).toMatchObject([
      { actor: 'C-15', handeling: 'beschikking voorbereiden', doel: 'besluit voorbereiden' },
      { actor: 'T-1', handeling: 'vaststellen en bekendmaken geweigerd', doel: 'besluit nemen' },
    ]);
    for (const regel of o.regels()) expect(regel).toMatchObject({ objecttype: 'beschikking', objectId: 'A-1' });

    // 4. Na het goedkeuren wacht ze op vaststellen, en dan slaagt het.
    const naToets = await o.besluiten.keurGoed(TARA, 'A-1', { versie: 1, verslagversie: 1 });
    expect(naToets.stand).toBe('wacht op vaststellen');
    expect(o.regels().at(-1)).toMatchObject({ actor: 'T-1', handeling: 'toetsen', doel: 'besluit toetsen' });
    o.klok.nu = BEKENDMAKEN;
    expect(await o.vaststellen.stelVast(TARA, 'A-1', { versie: 1, verslagversie: 1 })).toMatchObject({
      stand: 'bekendgemaakt',
    });
  });

  it('na terugsturen wordt vaststellen ook geweigerd (GC-144)', async () => {
    const o = opzet();
    await o.voorbereiden.opslaan(FATIMA, 'M-1', CONCEPT, null);
    await o.voorbereiden.aanbieden(FATIMA, 'M-1', { versie: 1, verslagversie: 1 });

    await o.besluiten.stuurTerug(ALLEEN_TOETSER, 'A-1', {
      versie: 1,
      verslagversie: 1,
      reden: 'Synthetisch: de motivering is te kort',
    });
    expect(await fout(o.vaststellen.stelVast(TARA, 'A-1', { versie: 1, verslagversie: 1 }))).toMatchObject({
      reden: 'teruggestuurd',
    });

    expect(o.opslag.beschikkingen).toEqual([]);
    expect(o.opslag.meldingen.map((m) => m.status)).toEqual(['in behandeling']);
  });

  it('R-029: na een goedkeuring is het concept veranderd: weer niet aangeboden, dus geweigerd', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o);
    await o.voorbereiden.opslaan(FATIMA, 'M-1', { ...CONCEPT, motivering: 'Synthetisch: aangepast na de toets' }, 1);
    o.opslag.audit = [];

    expect(await fout(o.vaststellen.stelVast(TARA, 'A-1', { versie: 2, verslagversie: 1 }))).toMatchObject({
      reden: 'niet aangeboden',
    });
    expect(o.audit()).toEqual(['T-1: vaststellen en bekendmaken geweigerd beschikking A-1 (besluit nemen)']);
  });

  it('zonder concept: niet aangeboden', async () => {
    const o = opzet();
    expect(await fout(o.vaststellen.stelVast(TARA, 'A-1', { versie: 1, verslagversie: 1 }))).toMatchObject({
      reden: 'niet aangeboden',
    });
  });

  it('een andere versie dan de besluitvormer zag: concept veranderd (409)', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o);

    const antwoord = await fout(o.vaststellen.stelVast(TARA, 'A-1', { versie: 2, verslagversie: 1 }));

    expect(antwoord).toBeInstanceOf(StandVeranderd);
    expect(antwoord).toMatchObject({ reden: 'concept veranderd' });
    expect(await fout(o.vaststellen.stelVast(TARA, 'A-1', {}))).toBeInstanceOf(StandVeranderd);
    expect(o.opslag.beschikkingen).toEqual([]);
  });

  it('GC-145: zonder toets (Heuvelstad) wacht het concept na het aanbieden op vaststellen; bekendmaken slaagt', async () => {
    // De instelling `nooit` is die van Heuvelstad; de zaak in deze opzet is verder dezelfde.
    const o = opzet('nooit');
    await o.voorbereiden.opslaan(FATIMA, 'M-1', CONCEPT, null);

    // 1. Na het aanbieden wacht ze meteen op vaststellen; er is geen toets.
    expect(await o.voorbereiden.aanbieden(FATIMA, 'M-1', { versie: 1, verslagversie: 1 })).toMatchObject({
      stand: 'wacht op vaststellen',
    });
    // 3. Toetsen wordt geweigerd.
    const toetsen = await fout(o.besluiten.keurGoed(TARA, 'A-1', { versie: 1, verslagversie: 1 }));
    expect(toetsen).toBeInstanceOf(BeschikkingGeweigerd);
    expect(toetsen).toMatchObject({ reden: 'geen toets in deze gemeente' });
    o.opslag.audit = [];

    // 2. Vaststellen en bekendmaken op 10 februari 2027 slaagt.
    o.klok.nu = '2027-02-10T10:00:00.000Z';
    const antwoord = await o.vaststellen.stelVast(TARA, 'A-1', { versie: 1, verslagversie: 1 });

    expect(antwoord).toMatchObject({ stand: 'bekendgemaakt', dagtekening: '2027-02-10' });
    expect(o.opslag.meldingen).toMatchObject([{ id: 'M-1', status: 'afgerond' }]);
    expect(o.opslag.toetsen).toEqual([]);
    expect(o.opslag.beschikkingen).toMatchObject([{ aanvraag: 'A-1', toets: 'nooit' }]);
    expect(o.audit()).toEqual(['T-1: vaststellen en bekendmaken beschikking A-1 (besluit nemen)', TOEWIJZEN]);
  });

  it('PL5: wie toetste, mag ook vaststellen', async () => {
    const o = opzet();
    await o.voorbereiden.opslaan(FATIMA, 'M-1', CONCEPT, null);
    await o.voorbereiden.aanbieden(FATIMA, 'M-1', { versie: 1, verslagversie: 1 });
    await o.besluiten.keurGoed(TARA, 'A-1', { versie: 1, verslagversie: 1 });
    o.klok.nu = BEKENDMAKEN;

    expect(await o.vaststellen.stelVast(TARA, 'A-1', { versie: 1, verslagversie: 1 })).toMatchObject({
      stand: 'bekendgemaakt',
    });
  });

  it('zonder functie of mandaatbesluit in de configuratie geweigerd, met wat ontbreekt (GC-146)', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o);
    o.opslag.instelling = { toets: 'altijd', functie: null, mandaatbesluit: null, gemeentecode: '0518' };

    const antwoord = await fout(o.vaststellen.stelVast(TARA, 'A-1', { versie: 1, verslagversie: 1 }));

    expect(antwoord).toBeInstanceOf(BeschikkingGeweigerd);
    expect(antwoord).toMatchObject({ reden: 'onvolledig', ontbreekt: ['functie', 'mandaatbesluit'] });
    expect(o.opslag.beschikkingen).toEqual([]);
    expect(o.audit()).toEqual(['T-1: vaststellen en bekendmaken geweigerd beschikking A-1 (besluit nemen)']);
  });

  it('GC-152: zonder instemming met het portaal geweigerd; niets verandert; daarna met instemming slaagt het', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o);
    o.opslag.instemmingen.clear();

    const antwoord = await fout(o.vaststellen.stelVast(TARA, 'A-1', { versie: 1, verslagversie: 1 }));

    // 1. 422 met de reden.
    expect(antwoord).toBeInstanceOf(BeschikkingGeweigerd);
    expect(antwoord).toMatchObject({ reden: 'bekendmaken per post is nog niet mogelijk' });
    // 2. Geen bericht; de beschikking wacht op vaststellen en de melding blijft in behandeling.
    expect(o.opslag.berichten).toEqual([]);
    expect(o.opslag.beschikkingen).toEqual([]);
    expect(o.opslag.meldingen).toMatchObject([{ id: 'M-1', status: 'in behandeling' }]);
    expect((await o.besluiten.lijst(TARA)).besluiten).toMatchObject([{ stand: 'wacht op vaststellen' }]);
    // 3. De beslistermijn loopt door: de dag na het einde is ze verstreken (R-027).
    const m1 = {
      meldingsdatum: kalenderdatum('2027-01-11'),
      onderzoekUitgevoerdOp: kalenderdatum('2027-02-01'),
      aanvraagdatum: kalenderdatum('2027-02-08'),
    };
    expect(bepaalLopendeTermijn(m1, kalenderdatum('2027-02-23'))).toMatchObject({
      termijn: 'beslistermijn',
      einddatum: '2027-02-22',
      status: 'verstreken',
    });
    // 4. Precies één auditregel voor de weigering (de lijst hierboven schreef er daarna één voor de raadpleging).
    expect(o.regels()[0]).toMatchObject({
      actor: 'T-1',
      handeling: 'vaststellen en bekendmaken geweigerd',
      objecttype: 'beschikking',
      objectId: 'A-1',
      doel: 'besluit nemen',
    });

    o.opslag.instemmingen.add('P-1');
    expect(await o.vaststellen.stelVast(TARA, 'A-1', { versie: 1, verslagversie: 1 })).toMatchObject({
      stand: 'bekendgemaakt',
    });
  });

  it('GC-153: zonder de rol besluitvormer geweigerd (GeenRol) met een auditregel; ook een toetser en een consulent', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o);

    expect(await fout(o.vaststellen.stelVast(FATIMA, 'A-1', { versie: 1, verslagversie: 1 }))).toBeInstanceOf(GeenRol);
    expect(
      await fout(o.vaststellen.stelVast(ALLEEN_TEAMLEIDER, 'A-1', { versie: 1, verslagversie: 1 })),
    ).toBeInstanceOf(GeenRol);
    expect(await fout(o.vaststellen.stelVast(ALLEEN_TOETSER, 'A-1', { versie: 1, verslagversie: 1 }))).toBeInstanceOf(
      GeenRol,
    );

    // 1 en 2. Niets bekendgemaakt: de beschikking wacht op vaststellen en de melding blijft in behandeling.
    expect(o.opslag.beschikkingen).toEqual([]);
    expect(o.opslag.meldingen).toMatchObject([{ id: 'M-1', status: 'in behandeling' }]);
    // 3. Per poging één auditregel.
    expect(o.regels().map((r) => r.actor)).toEqual(['C-15', 'T-3', 'T-2']);
    for (const regel of o.regels()) {
      expect(regel).toMatchObject({
        handeling: 'vaststellen en bekendmaken geweigerd',
        objecttype: 'beschikking',
        objectId: 'A-1',
        doel: 'besluit nemen',
      });
    }
    expect((await o.besluiten.lijst(TARA)).besluiten).toMatchObject([{ stand: 'wacht op vaststellen' }]);
  });

  it('een onbekende aanvraag: niet gevonden, met een auditregel', async () => {
    const o = opzet();

    expect(await fout(o.vaststellen.stelVast(TARA, 'A-9', { versie: 1, verslagversie: 1 }))).toBeInstanceOf(
      MeldingNietGevonden,
    );
    expect(o.audit()).toEqual(['T-1: vaststellen en bekendmaken geweigerd beschikking A-9 (besluit nemen)']);
  });

  it('GC-154: bekendmaken op de laatste dag is binnen de termijn, de dag erna niet; beide slagen', async () => {
    const opDeLaatsteDag = opzet();
    await klaarVoorVaststellen(opDeLaatsteDag);
    opDeLaatsteDag.klok.nu = '2027-02-22T22:30:00.000Z'; // 23:30 Nederlandse tijd
    expect(await opDeLaatsteDag.vaststellen.stelVast(TARA, 'A-1', { versie: 1, verslagversie: 1 })).toMatchObject({
      dagtekening: '2027-02-22',
      uitersteDatum: '2027-02-22',
      binnenBeslistermijn: true,
    });

    const eenDagLater = opzet();
    await klaarVoorVaststellen(eenDagLater);
    eenDagLater.klok.nu = '2027-02-22T23:30:00.000Z'; // 00:30 Nederlandse tijd op 23 februari
    expect(await eenDagLater.vaststellen.stelVast(TARA, 'A-1', { versie: 1, verslagversie: 1 })).toMatchObject({
      dagtekening: '2027-02-23',
      uitersteDatum: '2027-02-22',
      binnenBeslistermijn: false,
    });
  });

  it('GC-155: alleen de cliënt leest de beschikking als bericht; een ander krijgt niets, met een auditregel', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o);
    await o.vaststellen.stelVast(TARA, 'A-1', { versie: 1, verslagversie: 1 });
    // De berichten zoals het portaal ze leest (R-021): de use case van de berichten boven wat het bekendmaken schreef.
    const gelezen: AuditRegel[] = [];
    const personen: Record<string, string> = { [TESTBSN_A]: 'P-1', [TESTBSN_B]: 'P-2' };
    const berichten = new Berichten(
      {
        persoonMetBsn: async (_g, bsn) => personen[bsn],
        rollenBij: async () => [],
        zaak: async () => undefined,
        meldingenAlsCliënt: async () => [],
      },
      {
        binnen: async (_g, werk) =>
          werk({
            berichtenVan: async (persoon) => (o.opslag.berichten as Bericht[]).filter((b) => b.persoon === persoon),
            bericht: async (id) => (o.opslag.berichten as Bericht[]).find((b) => b.id === id),
            laatsteVersie: async () => undefined,
            voorkeur: async () => undefined,
            voegVoorkeurToe: async () => {},
            moetOpnieuwInstellen: async () => false,
            schrijfAudit: async (regel) => void gelezen.push(regel),
          }),
      },
      () => o.klok.nu,
    );
    const kees = { id: 'u-kees', gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_A) };
    const marieke = { id: 'u-marieke', gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_B) };

    // (a) Kees (P-1) opent BER-2.
    const bericht = await berichten.inzien(kees, 'BER-2');

    expect(bericht).toMatchObject({
      id: 'BER-2',
      soort: 'beschikking',
      inhoud: {
        aanvraagdatum: '2027-02-08',
        voorziening: { naam: 'hulp bij het huishouden' },
        motivering: MOTIVERING,
        namens: 'namens het college van burgemeester en wethouders van Vlietdorp, teammanager Wmo',
        dagtekening: '2027-02-15',
      },
    });
    expect((bericht.inhoud as { rechtsmiddelen: string }).rechtsmiddelen).toContain('zes weken');
    expect(gelezen).toMatchObject([
      { actor: 'P-1', handeling: 'raadplegen', objecttype: 'bericht', objectId: 'BER-2', doel: 'eigen zaak volgen' },
    ]);

    // (b) Marieke (P-2) probeert hetzelfde bericht te openen: niet gevonden (404), met één auditregel.
    expect(await fout(berichten.inzien(marieke, 'BER-2'))).toBeInstanceOf(MeldingNietGevonden);
    expect(gelezen.at(-1)).toMatchObject({
      actor: 'P-2',
      handeling: 'raadplegen geweigerd',
      objecttype: 'bericht',
      objectId: 'BER-2',
    });
    expect(gelezen).toHaveLength(2);
  });

  it('GC-156: de beschikking en het bericht noemen de functie en het college, en geen kenmerk van een medewerker', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o);

    await o.vaststellen.stelVast(TARA, 'A-1', { versie: 1, verslagversie: 1 });

    const beschikking = o.opslag.beschikkingen[0];
    // 1. De ondertekening.
    expect(beschikking?.inhoud.namens).toBe(
      'namens het college van burgemeester en wethouders van Vlietdorp, teammanager Wmo',
    );
    expect(o.opslag.instelling?.functie).toBe('teammanager Wmo');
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
    expect(o.opslag.audit.map((r) => r.regel.actor)).toEqual(['T-1', 'ketenverzender']);
  });

  it('een bezette melding: MeldingBezet met de auditregel `... bezet`, niets geschreven (ADR-0033)', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o);
    o.opslag.bezet.add('M-1');

    expect(await fout(o.vaststellen.stelVast(TARA, 'A-1', { versie: 1, verslagversie: 1 }))).toBeInstanceOf(
      MeldingBezet,
    );
    expect(o.opslag.beschikkingen).toEqual([]);
    expect(o.audit()).toEqual(['T-1: vaststellen en bekendmaken bezet beschikking A-1 (besluit nemen)']);
  });

  it('twee keer tegelijk: één slaagt, de ander is al bekendgemaakt; één beschikking, één bericht', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o);

    const uitkomsten = await Promise.all([
      fout(o.vaststellen.stelVast(TARA, 'A-1', { versie: 1, verslagversie: 1 })),
      fout(o.vaststellen.stelVast(TARA, 'A-1', { versie: 1, verslagversie: 1 })),
    ]);

    expect(uitkomsten.filter((u) => u === undefined)).toHaveLength(1);
    expect(uitkomsten.filter((u) => u instanceof StandVeranderd)).toHaveLength(1);
    expect(o.opslag.beschikkingen).toHaveLength(1);
    expect(o.opslag.berichten).toHaveLength(1);
  });
});

describe('R-031 de toewijzing bij het bekendmaken', () => {
  it('GC-158: één toewijzing met één nummer, één WMO301 in de wachtrij, en één auditregel `toewijzen` van de systeemactor', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o);

    await o.vaststellen.stelVast(TARA, 'A-1', { versie: 1, verslagversie: 1 });

    // 1. De toewijzing bij de beschikking, voor de aangevraagde voorziening van P-1.
    expect(o.opslag.aanvragen[0]).toMatchObject({ id: 'A-1', voorziening: { naam: 'hulp bij het huishouden' } });
    expect(o.opslag.berichten.map((b) => b.persoon)).toEqual(['P-1']);
    expect(o.opslag.toewijzingen).toEqual([
      {
        id: 'TW-1',
        aanvraag: 'A-1',
        melding: 'M-1',
        toewijzingsnummer: 1,
        aanbieder: 'aanbieder-vlietdorp',
        categorie: '01',
        code: 'VH01',
        toegewezenOp: BEKENDMAKEN,
        ingangsdatum: '2027-03-01',
        einddatum: '2027-08-31',
        omvang: { volume: 3, eenheid: 'uur', frequentie: 'per week' },
        redenNietViaBerichtenverkeer: null,
      },
    ]);
    // 2. Eén bericht in de wachtrij, met een eigen identificatie en de dagtekening van het bekendmaken.
    expect(o.opslag.uitgaand).toMatchObject([
      {
        id: 'UB-1',
        toewijzing: 'TW-1',
        soort: 'WMO301',
        identificatie: '1',
        dagtekening: '2027-02-15',
        aanleiding: 'bekendmaking',
        gemaaktOp: BEKENDMAKEN,
      },
    ]);
    // 3. Precies één regel voor de toewijzing: de systeemactor, met het doel `levering door aanbieder`.
    expect(o.opslag.audit.at(-1)?.regel).toEqual({
      actor: 'ketenverzender',
      actortype: 'systeem',
      handeling: 'toewijzen',
      objecttype: 'toewijzing',
      objectId: 'TW-1',
      doel: 'levering door aanbieder',
    });
    expect(o.audit().filter((regel) => regel.includes('toewijz'))).toEqual([TOEWIJZEN]);
  });

  it('stap C6: de consulent ziet daarna de toewijzing met de aanbieder en de stand van het bericht, zonder kenmerk of inhoud', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o);
    await o.vaststellen.stelVast(TARA, 'A-1', { versie: 1, verslagversie: 1 });

    const voor = await o.voorbereiden.inzien(FATIMA, 'M-1');
    if (voor.aanvraag === null) throw new Error('Geen aanvraag');
    expect(voor.toewijzing).toEqual({
      toewijzingsnummer: 1,
      aanbieder: 'Aanbieder Vlietdorp (synthetisch)',
      redenNietViaBerichtenverkeer: null,
      berichten: [{ aanleiding: 'bekendmaking', gemaaktOp: BEKENDMAKEN, stand: 'te versturen', retourcodes: [] }],
    });

    // De keten nam het aan en keurde het af: de stand volgt, met de retourcodes.
    o.opslag.aangenomen.add('UB-1');
    expect((await o.voorbereiden.inzien(FATIMA, 'M-1')) as object).toMatchObject({
      toewijzing: { berichten: [{ stand: 'wacht op retour' }] },
    });
    o.opslag.retouren.set('UB-1', 'afgekeurd');
    expect((await o.voorbereiden.inzien(FATIMA, 'M-1')) as object).toMatchObject({
      toewijzing: { berichten: [{ stand: 'afgekeurd', retourcodes: ['0001'] }] },
    });
    expect(JSON.stringify(voor.toewijzing)).not.toContain(KEES.bsn);
  });

  it('GC-161: het bericht noemt de gemeente, de aanbieder, de cliënt uit de BRP en het product; niets uit de motivering', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o);

    await o.vaststellen.stelVast(TARA, 'A-1', { versie: 1, verslagversie: 1 });

    expect(o.formaat.gemaakt).toEqual([
      {
        afzender: '0518',
        ontvanger: '00000001',
        identificatie: '1',
        dagtekening: '2027-02-15',
        client: {
          bsn: KEES.bsn,
          geboortedatum: KEES.geboortedatum,
          geslacht: 'man',
          naam: { geslachtsnaam: 'Hoop', voorvoegsel: 'de', voornamen: 'Kees' },
          adres: { straat: KEES.straat, huisnummer: 135, postcode: KEES.postcode, plaats: KEES.woonplaats },
        },
        product: {
          toewijzingsnummer: 1,
          categorie: '01',
          code: 'VH01',
          toewijzingsdatum: '2027-02-15',
          toewijzingstijd: '11:00:00',
          ingangsdatum: '2027-03-01',
          einddatum: '2027-08-31',
          omvang: { volume: 3, eenheid: 'uur', frequentie: 'per week' },
        },
      },
    ]);
    expect(o.opslag.uitgaand[0]).toMatchObject({ id: 'UB-1', toewijzing: 'TW-1' });
    expect(o.opslag.uitgaand[0]?.inhoud).toBe(JSON.stringify(o.formaat.gemaakt[0]));
    expect(o.opslag.uitgaand[0]?.inhoud).not.toContain('motivering');
    // Het BSN staat in het bericht en nergens in de audit.
    expect(JSON.stringify(o.opslag.audit)).not.toContain(KEES.bsn);
  });

  it('GC-159: vóór het bekendmaken, en na een geweigerde bekendmaking, is er geen toewijzing en is de wachtrij leeg', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o);
    expect(o.opslag.toewijzingen).toEqual([]);
    expect(o.opslag.uitgaand).toEqual([]);

    o.opslag.instemmingen.delete('P-1');
    expect(await fout(o.vaststellen.stelVast(TARA, 'A-1', { versie: 1, verslagversie: 1 }))).toBeInstanceOf(
      BeschikkingGeweigerd,
    );

    expect(o.opslag.toewijzingen).toEqual([]);
    expect(o.opslag.uitgaand).toEqual([]);
    expect(o.formaat.gemaakt).toEqual([]);
    expect(o.audit().join()).not.toContain('toewijzen');
  });

  it('GC-160: niet via het berichtenverkeer: een auditregel bij het zetten, een toewijzing met de reden, geen bericht, en de BRP wordt niet bevraagd', async () => {
    const o = opzet();
    const NIET_VIA = {
      ...CONCEPT,
      nietViaBerichtenverkeer: true,
      redenNietViaBerichtenverkeer: 'Synthetische reden: veiligheid van de cliënt.',
    };

    // 3. (b) Zonder reden weigert het opslaan (422 in de controller); er verandert niets.
    const zonderReden = await fout(
      o.voorbereiden.opslaan(FATIMA, 'M-1', { ...CONCEPT, nietViaBerichtenverkeer: true }, null),
    );
    expect(zonderReden).toBeInstanceOf(BeschikkingGeweigerd);
    expect(o.opslag.versies).toEqual([]);

    // 1. (a) Het zetten slaagt, met een eigen auditregel van de consulent.
    o.opslag.audit = [];
    await o.voorbereiden.opslaan(FATIMA, 'M-1', NIET_VIA, null);
    expect(o.regels()).toContainEqual({
      actor: 'C-15',
      actortype: 'medewerker',
      handeling: 'niet via het berichtenverkeer',
      objecttype: 'beschikking',
      objectId: 'A-1',
      doel: 'besluit voorbereiden',
    });
    await o.voorbereiden.aanbieden(FATIMA, 'M-1', { versie: 1, verslagversie: 1 });
    await o.besluiten.keurGoed(ALLEEN_TOETSER, 'A-1', { versie: 1, verslagversie: 1 });
    o.opslag.audit = [];
    o.klok.nu = BEKENDMAKEN;
    // Zonder de persoon in de BRP en zonder BSN: zonder bericht doet dat er niet toe.
    o.brp.personen = { vlietdorp: {} };
    o.opslag.bsns.clear();

    await o.vaststellen.stelVast(TARA, 'A-1', { versie: 1, verslagversie: 1 });

    // 2. (a) De beschikking en het bericht voor P-1 zijn er; in de uitgaande wachtrij staat niets.
    expect(o.opslag.beschikkingen).toHaveLength(1);
    expect(o.opslag.berichten).toMatchObject([{ persoon: 'P-1', soort: 'beschikking' }]);
    expect(o.opslag.toewijzingen).toMatchObject([
      {
        id: 'TW-1',
        toewijzingsnummer: 1,
        redenNietViaBerichtenverkeer: 'Synthetische reden: veiligheid van de cliënt.',
      },
    ]);
    expect(o.opslag.uitgaand).toEqual([]);
    expect(o.formaat.gemaakt).toEqual([]);
    expect(o.opslag.laatsteBerichtidentificatie).toBe(0);
    expect(o.audit()).toEqual(['T-1: vaststellen en bekendmaken beschikking A-1 (besluit nemen)', TOEWIJZEN]);
    // De reden staat niet in de audit.
    expect(JSON.stringify(o.opslag.audit)).not.toContain('veiligheid');
  });

  it.each([
    [
      'de gemeente heeft geen gemeentecode',
      (o: ReturnType<typeof opzet>) => {
        if (o.opslag.instelling) o.opslag.instelling = { ...o.opslag.instelling, gemeentecode: null };
      },
      'gemeente niet ingesteld',
    ],
    [
      'de voorziening heeft geen product',
      (o: ReturnType<typeof opzet>) => o.opslag.producten.clear(),
      'gemeente niet ingesteld',
    ],
    ['de cliënt heeft geen BSN', (o: ReturnType<typeof opzet>) => o.opslag.bsns.clear(), 'cliënt zonder BSN'],
    [
      'de BRP kent de cliënt niet',
      (o: ReturnType<typeof opzet>) => {
        o.brp.personen = { vlietdorp: {} };
      },
      'cliënt niet in de BRP',
    ],
  ] as const)(
    '%s: geweigerd (422), geen beschikking, geen toewijzing, de melding blijft in behandeling',
    async (_naam, breek, reden) => {
      const o = opzet();
      await klaarVoorVaststellen(o);
      breek(o);

      const antwoord = await fout(o.vaststellen.stelVast(TARA, 'A-1', { versie: 1, verslagversie: 1 }));

      expect(antwoord).toBeInstanceOf(BeschikkingGeweigerd);
      expect(antwoord).toMatchObject({ reden });
      expect(o.opslag.beschikkingen).toEqual([]);
      expect(o.opslag.berichten).toEqual([]);
      expect(o.opslag.toewijzingen).toEqual([]);
      expect(o.opslag.uitgaand).toEqual([]);
      expect(o.opslag.meldingen.map((m) => m.status)).toEqual(['in behandeling']);
      expect(o.audit()).toEqual(['T-1: vaststellen en bekendmaken geweigerd beschikking A-1 (besluit nemen)']);
    },
  );

  it('een bericht dat niet geldig is tegen de XSD: het bekendmaken mislukt als geheel, er blijft niets staan (ADR-0038, 3A)', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o);
    o.formaat.weiger = true;

    expect(await fout(o.vaststellen.stelVast(TARA, 'A-1', { versie: 1, verslagversie: 1 }))).toBeInstanceOf(
      OngeldigBericht,
    );

    expect(o.opslag.beschikkingen).toEqual([]);
    expect(o.opslag.berichten).toEqual([]);
    expect(o.opslag.toewijzingen).toEqual([]);
    expect(o.opslag.uitgaand).toEqual([]);
    expect(o.opslag.meldingen.map((m) => m.status)).toEqual(['in behandeling']);
    expect(o.audit()).toEqual([]);

    // Daarna kan het alsnog; het toewijzingsnummer van de mislukte poging komt niet terug (TR332: uniek).
    o.formaat.weiger = false;
    await o.vaststellen.stelVast(TARA, 'A-1', { versie: 1, verslagversie: 1 });
    expect(o.opslag.toewijzingen.map((t) => t.toewijzingsnummer)).toEqual([2]);
  });

  it('twee beschikkingen krijgen elk een eigen toewijzingsnummer en een eigen berichtidentificatie', async () => {
    const o = opzet();
    const [melding] = o.opslag.meldingen;
    const [aanvraag] = o.opslag.aanvragen;
    if (melding === undefined || aanvraag === undefined) throw new Error('de opzet heeft geen zaak');
    o.opslag.meldingen = [melding, { ...melding, id: 'M-2' }];
    o.opslag.cliënten.set('M-2', 'P-1');
    o.opslag.aanvragen = [aanvraag, { ...aanvraag, id: 'A-2', melding: 'M-2' }];
    await klaarVoorVaststellen(o);
    await o.voorbereiden.opslaan(FATIMA, 'M-2', CONCEPT, null);
    await o.voorbereiden.aanbieden(FATIMA, 'M-2', { versie: 1, verslagversie: null });
    await o.besluiten.keurGoed(ALLEEN_TOETSER, 'A-2', { versie: 1, verslagversie: null });

    await o.vaststellen.stelVast(TARA, 'A-1', { versie: 1, verslagversie: 1 });
    await o.vaststellen.stelVast(TARA, 'A-2', { versie: 1, verslagversie: null });

    expect(o.opslag.toewijzingen.map((t) => [t.aanvraag, t.toewijzingsnummer])).toEqual([
      ['A-1', 1],
      ['A-2', 2],
    ]);
    expect(o.opslag.uitgaand.map((u) => u.identificatie)).toEqual(['1', '2']);
  });

  it('R-005: zonder het doel `levering door aanbieder` bij de systeemactor start de use case niet', () => {
    const o = opzet();
    const zonderDoel = () => {
      throw new DoelNietToegestaan(KETENVERZENDER, 'levering door aanbieder');
    };

    expect(
      () =>
        new BeschikkingVaststellen(
          o.opslag,
          () => BEKENDMAKEN,
          () => 'ID',
          { bevraag: async () => undefined },
          o.formaat,
          zonderDoel,
        ),
    ).toThrow(DoelNietToegestaan);
  });
});
