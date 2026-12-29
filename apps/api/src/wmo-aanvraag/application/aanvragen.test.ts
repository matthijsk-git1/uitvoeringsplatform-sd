import { describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { TESTBSN_A, TESTBSN_ANDERE_GEMEENTE, TESTBSN_B } from '../../testhulp/bsn.testhulp.js';
import type { PortaalLezer } from '../../wmo-melding/application/eigen-zaak-inzien.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { bepaalLopendeTermijn } from '../../wmo-melding/domain/lopende-termijn.js';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { MeldingNietGevonden } from '../../wmo-melding/application/melding-inzien.js';
import { NOG_NIET_MOGELIJK } from '../domain/aanvraag.js';
import { AANGEVRAAGD_VELDEN, AanvraagGeweigerd, AlAangevraagd } from './aanvraag-vastleggen.js';
import { AanvraagRegistreren } from './aanvraag-registreren.js';
import { AanvraagDoen } from './aanvragen.js';
import { GeheugenAanvraagopslag } from './geheugen-aanvraagopslag.testhulp.js';

// Concept-cases GC-129 tot en met GC-136 (docs/context/wmo-aanvraag/golden-cases/): aanvragen in het portaal en
// registreren door de consulent (R-025, R-016, R-026; ADR-0037). Gemeente Vlietdorp; ID's synthetisch [A]. M-1 is van
// P-1 (Kees de Hoop), meldingsdatum 2027-01-11, einde onderzoekstermijn 2027-02-22, toegewezen aan C-15 (Fatima),
// status in behandeling. Verslag V-1 versie 1 is verstrekt op 2027-02-01. P-2 (Marieke) meldde namens P-1.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const KEES = { id: 'u-kees', gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_A) };
const MARIEKE = { id: 'u-marieke', gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_B) };
const VREEMDE = { id: 'u-vreemd', gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_ANDERE_GEMEENTE) };
const FATIMA = { id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] };
const DAAN = { id: 'C-16', gemeente: vlietdorp, rollen: ['consulent'] };
const TARA = { id: 'T-1', gemeente: vlietdorp, rollen: ['teamleider', 'toetser', 'besluitvormer'] };
const VERSTREKT = '2027-02-01T09:00:00.000Z';
/** 2027-02-08 om 10:15 Nederlandse tijd (wintertijd, UTC+1). */
const MAANDAG_1015 = '2027-02-08T09:15:00.000Z';

function opzet(nu: string = MAANDAG_1015, verstrekt: string | null = VERSTREKT) {
  const opslag = new GeheugenAanvraagopslag();
  opslag.meldingen = [
    {
      id: 'M-1',
      zaaknummer: '2027-000001',
      meldingsdatum: '2027-01-11',
      toegewezenAan: 'C-15',
      status: 'in behandeling',
      team: 'T-V1',
      eersteVerstrekking: verstrekt,
    },
  ];
  opslag.cliënten.set('M-1', 'P-1');
  opslag.instemmingen.add('P-1');
  const personen: Record<string, string> = { [TESTBSN_A]: 'P-1', [TESTBSN_B]: 'P-2' };
  const portaal: PortaalLezer = {
    persoonMetBsn: async (_g, bsn) => personen[bsn],
    rollenBij: async (_g, melding, persoon) =>
      melding !== 'M-1' ? [] : persoon === 'P-1' ? ['cliënt'] : persoon === 'P-2' ? ['melder namens'] : [],
    zaak: async () => undefined,
    meldingenAlsCliënt: async () => [],
  };
  let teller = 0;
  const nieuwId = () => String((teller += 1));
  const klok = { nu };
  return {
    opslag,
    klok,
    doen: new AanvraagDoen(portaal, opslag, () => klok.nu, nieuwId),
    registreren: new AanvraagRegistreren(opslag, () => klok.nu, nieuwId),
    audit: () => opslag.audit.map((a) => a.regel),
  };
}

const fout = async (belofte: Promise<unknown>): Promise<unknown> =>
  belofte.then(
    () => undefined,
    (f: unknown) => f,
  );

describe('R-025 aanvragen in het portaal', () => {
  it('GC-129: de cliënt vraagt aan na een verstrekt verslag: aanvraag, uiterste datum, bericht en één auditregel', async () => {
    const { opslag, doen, audit } = opzet();

    const antwoord = await doen.aanvragen(KEES, 'M-1', { voorziening: 'hulp-bij-het-huishouden' });

    expect(Object.keys(antwoord).sort()).toEqual([...AANGEVRAAGD_VELDEN].sort());
    expect(antwoord).toMatchObject({
      id: 'A-1',
      melding: 'M-1',
      bevestiging: {
        regel: 'R-025',
        aanvraagdatum: '2027-02-08',
        ontvangenOp: MAANDAG_1015,
        weg: 'portaal',
        voorziening: { id: 'hulp-bij-het-huishouden', naam: 'hulp bij het huishouden' },
        beslistermijn: { einddatum: '2027-02-22' },
      },
    });
    expect(opslag.aanvragen).toEqual([
      {
        id: 'A-1',
        melding: 'M-1',
        voorziening: { id: 'hulp-bij-het-huishouden', naam: 'hulp bij het huishouden' },
        aanvraagdatum: '2027-02-08',
        weg: 'portaal',
        ontvangenOp: MAANDAG_1015,
        geregistreerdOp: null,
        geregistreerdDoor: null,
      },
    ]);
    expect(opslag.berichten).toEqual([
      {
        id: 'B-2',
        persoon: 'P-1',
        melding: 'M-1',
        soort: 'ontvangstbevestiging aanvraag',
        inhoud: antwoord.bevestiging,
        toegankelijkOp: MAANDAG_1015,
        beslissingTot: '2027-02-22',
      },
    ]);
    // De status van de melding verandert niet: de opslag kan haar niet eens schrijven.
    expect(opslag.meldingen[0]?.status).toBe('in behandeling');
    expect(audit()).toEqual([
      {
        actor: 'P-1',
        actortype: 'persoon',
        handeling: 'aanvragen',
        objecttype: 'aanvraag',
        objectId: 'A-1',
        doel: 'aanvraag doen',
      },
    ]);
  });

  it('zonder instemming met het portaal: de aanvraag slaagt, er ontstaat geen bericht (B-007 art. 2:8)', async () => {
    const { opslag, doen } = opzet();
    opslag.instemmingen.clear();

    const antwoord = await doen.aanvragen(KEES, 'M-1', { voorziening: 'begeleiding' });

    expect(antwoord.bevestiging.beslistermijn.einddatum).toBe('2027-02-22');
    expect(opslag.aanvragen).toHaveLength(1);
    expect(opslag.berichten).toEqual([]);
  });

  it('GC-171: alsnog instemmen bij het aanvragen: de instemming is vastgelegd en de bevestiging komt als bericht', async () => {
    // Melding van 2027-01-11, verslag verstrekt op 2027-02-01; P-1 stemde bij het melden niet in (besluit 9).
    const { opslag, doen, audit } = opzet();
    opslag.instemmingen.clear();

    const antwoord = await doen.aanvragen(KEES, 'M-1', { voorziening: 'begeleiding', instemmingPortaal: true });

    expect(antwoord).toMatchObject({ id: 'A-1', melding: 'M-1' });
    expect(opslag.aanvragen).toMatchObject([
      { id: 'A-1', melding: 'M-1', voorziening: { id: 'begeleiding' }, aanvraagdatum: '2027-02-08' },
    ]);
    expect([...opslag.instemmingen]).toEqual(['P-1']);
    expect(opslag.berichten).toMatchObject([
      { persoon: 'P-1', soort: 'ontvangstbevestiging aanvraag', beslissingTot: '2027-02-22' },
    ]);
    // Hoort bij de handeling aanvragen: geen eigen auditregel (zoals bij het melden, ADR-0028).
    expect(audit()).toEqual([
      {
        actor: 'P-1',
        actortype: 'persoon',
        handeling: 'aanvragen',
        objecttype: 'aanvraag',
        objectId: 'A-1',
        doel: 'aanvraag doen',
      },
    ]);
  });

  it('instemmingPortaal false of weggelaten legt geen instemming vast', async () => {
    const { opslag, doen } = opzet();
    opslag.instemmingen.clear();

    await doen.aanvragen(KEES, 'M-1', { voorziening: 'begeleiding', instemmingPortaal: false });

    expect([...opslag.instemmingen]).toEqual([]);
    expect(opslag.berichten).toEqual([]);
  });

  it('een geweigerde aanvraag legt de instemming niet vast (R-016)', async () => {
    const { opslag, doen } = opzet(MAANDAG_1015, null);
    opslag.instemmingen.clear();

    const weigering = await fout(doen.aanvragen(KEES, 'M-1', { voorziening: 'begeleiding', instemmingPortaal: true }));

    expect(weigering).toBeInstanceOf(AanvraagGeweigerd);
    expect([...opslag.instemmingen]).toEqual([]);
    expect(opslag.aanvragen).toEqual([]);
  });

  it('kort na middernacht telt de dag in Nederland; het einde schuift over het weekend (GC-130)', async () => {
    // 2027-02-13 (zaterdag) 00:20 Nederlandse tijd is 2027-02-12 23:20 UTC.
    const { doen } = opzet('2027-02-12T23:20:00.000Z');

    const { bevestiging } = await doen.aanvragen(KEES, 'M-1', { voorziening: 'begeleiding' });

    expect(bevestiging.aanvraagdatum).toBe('2027-02-13');
    expect(bevestiging.beslistermijn.einddatum).toBe('2027-03-01');
  });

  it('GC-131: vóór het onderzoek en binnen de onderzoekstermijn: 422, geen aanvraag, één auditregel op de melding', async () => {
    const { opslag, doen, audit } = opzet('2027-01-25T09:00:00.000Z', null);

    const weigering = await fout(doen.aanvragen(KEES, 'M-1', { voorziening: 'begeleiding' }));

    expect(weigering).toBeInstanceOf(AanvraagGeweigerd);
    expect(weigering).toMatchObject({ reden: 'aanvragen nog niet mogelijk', uitleg: NOG_NIET_MOGELIJK });
    expect(opslag.aanvragen).toEqual([]);
    expect(opslag.berichten).toEqual([]);
    expect(audit()).toEqual([
      {
        actor: 'P-1',
        actortype: 'persoon',
        handeling: 'aanvragen geweigerd',
        objecttype: 'melding',
        objectId: 'M-1',
        doel: 'aanvraag doen',
      },
    ]);
  });

  it('op de laatste dag van de onderzoekstermijn zonder verslag kan het nog niet (GC-132)', async () => {
    const { opslag, doen } = opzet('2027-02-22T09:00:00.000Z', null);

    expect(await fout(doen.aanvragen(KEES, 'M-1', { voorziening: 'begeleiding' }))).toBeInstanceOf(AanvraagGeweigerd);
    expect(opslag.aanvragen).toEqual([]);
  });

  it('GC-132: de dag na de onderzoekstermijn kan de cliënt aanvragen zonder verslag; een gewone beslistermijn', async () => {
    // 2027-02-23 (dinsdag) om 09:00 Nederlandse tijd; er is geen verstrekte versie van het verslag.
    const { opslag, doen } = opzet('2027-02-23T08:00:00.000Z', null);

    const { bevestiging } = await doen.aanvragen(KEES, 'M-1', { voorziening: 'begeleiding' });

    expect(bevestiging.aanvraagdatum).toBe('2027-02-23');
    expect(bevestiging.beslistermijn.einddatum).toBe('2027-03-09');
    // Een verslag dat daarna alsnog wordt verstrekt, verandert de aanvraag niet: ze is alleen toegevoegd.
    expect(opslag.aanvragen[0]).toMatchObject({ id: 'A-1', aanvraagdatum: '2027-02-23' });
    // En het einde van de beslistermijn blijft staan als het verslag op 2 maart alsnog komt (R-027).
    const metVerslag = {
      meldingsdatum: kalenderdatum('2027-01-11'),
      onderzoekUitgevoerdOp: kalenderdatum('2027-03-02'),
      aanvraagdatum: kalenderdatum('2027-02-23'),
    };
    expect(bepaalLopendeTermijn(metVerslag, kalenderdatum('2027-03-03'), [])).toMatchObject({
      termijn: 'beslistermijn',
      einddatum: '2027-03-09',
    });
  });

  it('GC-157: na "ziet af" blijft de melding staan met onderzoek uitgevoerd, en kan de cliënt later nog aanvragen', async () => {
    // Maandag 8 maart 2027, 10:00 Nederlandse tijd. Het verslag is verstrekt op 1 februari; er is geen aanvraag.
    const { opslag, doen, audit } = opzet('2027-03-08T09:00:00.000Z');
    const m1 = opslag.meldingen[0];
    expect(m1).toMatchObject({ id: 'M-1', status: 'in behandeling' });
    const zonderAanvraag = {
      meldingsdatum: kalenderdatum('2027-01-11'),
      onderzoekUitgevoerdOp: kalenderdatum('2027-02-01'),
      aanvraagdatum: null,
    };
    expect(bepaalLopendeTermijn(zonderAanvraag, kalenderdatum('2027-03-08'), []).status).toBe('onderzoek uitgevoerd');

    const { bevestiging } = await doen.aanvragen(KEES, 'M-1', { voorziening: 'begeleiding' });

    expect(bevestiging.aanvraagdatum).toBe('2027-03-08');
    expect(bevestiging.beslistermijn.einddatum).toBe('2027-03-22');
    expect(audit()).toMatchObject([{ actor: 'P-1', handeling: 'aanvragen', objecttype: 'aanvraag' }]);
    expect(opslag.meldingen[0]?.status).toBe('in behandeling');
  });

  it('GC-135: een tweede aanvraag bij dezelfde melding: 409, de eerste blijft, de auditregel staat op de eerste', async () => {
    const { opslag, doen, audit, klok } = opzet();
    await doen.aanvragen(KEES, 'M-1', { voorziening: 'hulp-bij-het-huishouden' });
    const eerste = structuredClone(opslag.aanvragen);

    klok.nu = '2027-02-09T09:00:00.000Z';
    const weigering = await fout(doen.aanvragen(KEES, 'M-1', { voorziening: 'begeleiding' }));

    expect(weigering).toBeInstanceOf(AlAangevraagd);
    expect(opslag.aanvragen).toEqual(eerste);
    expect(opslag.aanvragen).toMatchObject([{ id: 'A-1', aanvraagdatum: '2027-02-08' }]);
    expect(opslag.berichten).toMatchObject([{ beslissingTot: '2027-02-22' }]);
    expect(opslag.berichten).toHaveLength(1);
    expect(audit().at(-1)).toEqual({
      actor: 'P-1',
      actortype: 'persoon',
      handeling: 'aanvragen geweigerd',
      objecttype: 'aanvraag',
      objectId: 'A-1',
      doel: 'aanvraag doen',
    });
    expect(audit()).toHaveLength(2);
  });

  it('GC-136: de melder namens en een inwoner zonder betrokkenheid: 404 met een auditregel; de cliënt kan daarna wel', async () => {
    const { opslag, doen, audit } = opzet();

    expect(await fout(doen.aanvragen(MARIEKE, 'M-1', { voorziening: 'begeleiding' }))).toBeInstanceOf(
      MeldingNietGevonden,
    );
    expect(await fout(doen.aanvragen(VREEMDE, 'M-1', { voorziening: 'begeleiding' }))).toBeInstanceOf(
      MeldingNietGevonden,
    );
    expect(opslag.aanvragen).toEqual([]);
    expect(audit()).toEqual([
      {
        actor: 'P-2',
        actortype: 'persoon',
        handeling: 'aanvragen geweigerd',
        objecttype: 'melding',
        objectId: 'M-1',
        doel: 'aanvraag doen',
      },
      // Geen persoon in de gemeente: de inlog als actor (ADR-0025).
      {
        actor: 'u-vreemd',
        actortype: 'inlog',
        handeling: 'aanvragen geweigerd',
        objecttype: 'melding',
        objectId: 'M-1',
        doel: 'aanvraag doen',
      },
    ]);

    await doen.aanvragen(KEES, 'M-1', { voorziening: 'begeleiding' });
    expect(opslag.aanvragen).toHaveLength(1);
    expect(audit().at(-1)).toMatchObject({ actor: 'P-1', handeling: 'aanvragen', objecttype: 'aanvraag' });
  });

  it('een melding die niet bestaat: 404 met een auditregel, ook voor de cliënt van een andere melding', async () => {
    const { doen, audit } = opzet();

    expect(await fout(doen.aanvragen(KEES, 'M-404', { voorziening: 'begeleiding' }))).toBeInstanceOf(
      MeldingNietGevonden,
    );
    expect(audit()).toMatchObject([{ handeling: 'aanvragen geweigerd', objecttype: 'melding', objectId: 'M-404' }]);
  });

  it('zonder de rol inwoner, ook met een BSN: 404 met een auditregel (rol en doel, niet de relatie alleen)', async () => {
    const { opslag, doen, audit } = opzet();

    const weigering = await fout(
      doen.aanvragen({ ...KEES, rollen: ['consulent'] }, 'M-1', { voorziening: 'begeleiding' }),
    );

    expect(weigering).toBeInstanceOf(MeldingNietGevonden);
    expect(opslag.aanvragen).toEqual([]);
    expect(audit()).toMatchObject([{ handeling: 'aanvragen geweigerd', objectId: 'M-1' }]);
  });

  it.each([[undefined], ['traplift'], ['']])(
    'een voorziening buiten de lijst van de gemeente (%s): 422 met een auditregel (PL3)',
    async (voorziening) => {
      const { opslag, doen, audit } = opzet();

      const weigering = await fout(doen.aanvragen(KEES, 'M-1', { voorziening }));

      expect(weigering).toBeInstanceOf(AanvraagGeweigerd);
      expect(weigering).toMatchObject({ reden: 'onbekende voorziening' });
      expect(opslag.aanvragen).toEqual([]);
      expect(audit()).toMatchObject([{ handeling: 'aanvragen geweigerd', objecttype: 'melding', objectId: 'M-1' }]);
    },
  );

  it('twee aanvragen tegelijk: de lock laat er één door, de andere krijgt 409 (ADR-0033, LES-0015)', async () => {
    const { opslag, doen } = opzet();

    const uitkomsten = await Promise.allSettled([
      doen.aanvragen(KEES, 'M-1', { voorziening: 'begeleiding' }),
      doen.aanvragen(KEES, 'M-1', { voorziening: 'hulp-bij-het-huishouden' }),
    ]);

    expect(uitkomsten.map((u) => u.status).sort()).toEqual(['fulfilled', 'rejected']);
    const geweigerd = uitkomsten.find((u) => u.status === 'rejected');
    expect(geweigerd?.status === 'rejected' && geweigerd.reason).toBeInstanceOf(AlAangevraagd);
    expect(opslag.aanvragen).toHaveLength(1);
    expect(opslag.berichten).toHaveLength(1);
    expect(opslag.audit.map((a) => a.regel.handeling).sort()).toEqual(['aanvragen', 'aanvragen geweigerd']);
  });

  it('de melding is even bezet: MeldingBezet met de auditregel aanvragen bezet, en geen aanvraag', async () => {
    const { opslag, doen, audit } = opzet();
    opslag.bezet.add('M-1');

    expect(await fout(doen.aanvragen(KEES, 'M-1', { voorziening: 'begeleiding' }))).toBeInstanceOf(MeldingBezet);

    expect(opslag.aanvragen).toEqual([]);
    expect(audit()).toEqual([
      {
        actor: 'P-1',
        actortype: 'persoon',
        handeling: 'aanvragen bezet',
        objecttype: 'melding',
        objectId: 'M-1',
        doel: 'aanvraag doen',
      },
    ]);
  });
});

describe('R-025 een aanvraag registreren in de werkplek', () => {
  /** 2027-02-10 (woensdag) om 10:00 Nederlandse tijd. */
  const WOENSDAG = '2027-02-10T09:00:00.000Z';
  const POST = { voorziening: 'hulp-bij-het-huishouden', weg: 'post', dagVanOntvangst: '2027-02-08' };

  it('GC-133: de dag van ontvangst is de aanvraagdatum, niet de dag van registreren; bericht en één auditregel', async () => {
    const { opslag, registreren, audit } = opzet(WOENSDAG);

    const antwoord = await registreren.registreer(FATIMA, 'M-1', POST);

    // Geregistreerd op woensdag 10 februari; de aanvraagdatum is de dag van ontvangst.
    expect(antwoord.bevestiging.aanvraagdatum).not.toBe('2027-02-10');
    expect(antwoord.bevestiging).toMatchObject({
      aanvraagdatum: '2027-02-08',
      ontvangenOp: null,
      weg: 'post',
      beslistermijn: { einddatum: '2027-02-22' },
    });
    expect(opslag.aanvragen).toEqual([
      {
        id: 'A-1',
        melding: 'M-1',
        voorziening: { id: 'hulp-bij-het-huishouden', naam: 'hulp bij het huishouden' },
        aanvraagdatum: '2027-02-08',
        weg: 'post',
        ontvangenOp: null,
        geregistreerdOp: WOENSDAG,
        geregistreerdDoor: 'C-15',
      },
    ]);
    // Het bericht is voor de cliënt en wordt toegankelijk bij het registreren.
    expect(opslag.berichten).toMatchObject([
      { persoon: 'P-1', melding: 'M-1', toegankelijkOp: WOENSDAG, beslissingTot: '2027-02-22' },
    ]);
    expect(audit()).toEqual([
      {
        actor: 'C-15',
        actortype: 'medewerker',
        handeling: 'aanvraag registreren',
        objecttype: 'aanvraag',
        objectId: 'A-1',
        doel: 'besluit voorbereiden',
      },
    ]);
  });

  it('zonder instemming ontstaat er geen bericht en slaagt het registreren toch (GC-133)', async () => {
    const { opslag, registreren } = opzet(WOENSDAG);
    opslag.instemmingen.clear();

    await registreren.registreer(FATIMA, 'M-1', POST);

    expect(opslag.aanvragen).toHaveLength(1);
    expect(opslag.berichten).toEqual([]);
  });

  it('GC-134: een dag van ontvangst in de toekomst: 422, geen aanvraag, één auditregel op de melding', async () => {
    const { opslag, registreren, audit } = opzet(WOENSDAG);

    const weigering = await fout(registreren.registreer(FATIMA, 'M-1', { ...POST, dagVanOntvangst: '2027-02-11' }));

    expect(weigering).toBeInstanceOf(AanvraagGeweigerd);
    expect(weigering).toMatchObject({ reden: 'dag van ontvangst in de toekomst' });
    expect(opslag.aanvragen).toEqual([]);
    expect(audit()).toEqual([
      {
        actor: 'C-15',
        actortype: 'medewerker',
        handeling: 'aanvraag registreren geweigerd',
        objecttype: 'melding',
        objectId: 'M-1',
        doel: 'besluit voorbereiden',
      },
    ]);
  });

  it('de dag van registreren zelf mag als dag van ontvangst', async () => {
    const { registreren } = opzet(WOENSDAG);

    const { bevestiging } = await registreren.registreer(FATIMA, 'M-1', { ...POST, dagVanOntvangst: '2027-02-10' });

    expect(bevestiging.aanvraagdatum).toBe('2027-02-10');
  });

  it('R-016 op de dag van ontvangst: een aanvraag die binnenkwam vóór het verslag was verstrekt, wordt geweigerd', async () => {
    const { opslag, registreren } = opzet(WOENSDAG);

    // Het verslag is op 2027-02-01 verstrekt; de aanvraag kwam op 2027-01-29 binnen, binnen de onderzoekstermijn.
    const weigering = await fout(registreren.registreer(FATIMA, 'M-1', { ...POST, dagVanOntvangst: '2027-01-29' }));

    expect(weigering).toMatchObject({ reden: 'aanvragen nog niet mogelijk' });
    expect(opslag.aanvragen).toEqual([]);
    // Op de dag van de verstrekking zelf kan het wel.
    await registreren.registreer(FATIMA, 'M-1', { ...POST, dagVanOntvangst: '2027-02-01' });
    expect(opslag.aanvragen).toHaveLength(1);
  });

  it.each([
    [{ ...POST, weg: 'portaal' }, 'onbekende weg'],
    [{ ...POST, weg: undefined }, 'onbekende weg'],
    [{ ...POST, voorziening: ' ' }, 'voorziening ontbreekt'],
    [{ ...POST, voorziening: 'traplift' }, 'onbekende voorziening'],
    [{ ...POST, dagVanOntvangst: undefined }, 'dag van ontvangst ontbreekt of is geen datum'],
    [{ ...POST, dagVanOntvangst: '2027-02-30' }, 'dag van ontvangst ontbreekt of is geen datum'],
  ])('een invoerfout: 422 met de reden en een auditregel (%j)', async (invoer, reden) => {
    const { opslag, registreren, audit } = opzet(WOENSDAG);

    const weigering = await fout(registreren.registreer(FATIMA, 'M-1', invoer));

    expect(weigering).toBeInstanceOf(AanvraagGeweigerd);
    expect(weigering).toMatchObject({ reden });
    expect(opslag.aanvragen).toEqual([]);
    expect(audit()).toMatchObject([{ handeling: 'aanvraag registreren geweigerd', objecttype: 'melding' }]);
  });

  it.each([
    ['een consulent zonder toewijzing', DAAN, 'M-1'],
    ['de teamleider, toetser en besluitvormer', TARA, 'M-1'],
    ['de consulent zonder de rol', { ...FATIMA, rollen: ['teamleider'] }, 'M-1'],
    ['een melding die niet bestaat', FATIMA, 'M-404'],
  ])('%s: 404 met een auditregel, zonder te zeggen of de melding bestaat (ADR-0020)', async (_wie, wie, melding) => {
    const { opslag, registreren, audit } = opzet(WOENSDAG);

    expect(await fout(registreren.registreer(wie, melding, POST))).toBeInstanceOf(MeldingNietGevonden);

    expect(opslag.aanvragen).toEqual([]);
    expect(audit()).toEqual([
      {
        actor: wie.id,
        actortype: 'medewerker',
        handeling: 'aanvraag registreren geweigerd',
        objecttype: 'melding',
        objectId: melding,
        doel: 'besluit voorbereiden',
      },
    ]);
  });

  it('na een aanvraag uit het portaal: registreren geeft 409, ook met een invoerfout, op de bestaande aanvraag', async () => {
    const { opslag, doen, registreren, audit, klok } = opzet();
    await doen.aanvragen(KEES, 'M-1', { voorziening: 'begeleiding' });

    klok.nu = WOENSDAG;
    expect(await fout(registreren.registreer(FATIMA, 'M-1', POST))).toBeInstanceOf(AlAangevraagd);
    expect(await fout(registreren.registreer(FATIMA, 'M-1', { ...POST, weg: 'fax' }))).toBeInstanceOf(AlAangevraagd);

    expect(opslag.aanvragen).toHaveLength(1);
    expect(audit().at(-1)).toMatchObject({
      handeling: 'aanvraag registreren geweigerd',
      objecttype: 'aanvraag',
      objectId: 'A-1',
    });
  });

  it('een melding zonder cliënt: 422, want er is niemand die aanvraagt', async () => {
    const { opslag, registreren } = opzet(WOENSDAG);
    opslag.cliënten.clear();

    expect(await fout(registreren.registreer(FATIMA, 'M-1', POST))).toMatchObject({
      reden: 'geen cliënt bij de melding',
    });
    expect(opslag.aanvragen).toEqual([]);
  });

  it('de melding is even bezet: MeldingBezet met de auditregel aanvraag registreren bezet', async () => {
    const { opslag, registreren, audit } = opzet(WOENSDAG);
    opslag.bezet.add('M-1');

    expect(await fout(registreren.registreer(FATIMA, 'M-1', POST))).toBeInstanceOf(MeldingBezet);

    expect(audit()).toMatchObject([
      { actor: 'C-15', handeling: 'aanvraag registreren bezet', objecttype: 'melding', objectId: 'M-1' },
    ]);
  });
});
