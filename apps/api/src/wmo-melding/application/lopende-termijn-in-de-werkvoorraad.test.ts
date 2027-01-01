import { describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { type GemeenteId, parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { MeldingInzien, MeldingNietGevonden } from './melding-inzien.js';
import type { MeldingGegevens } from './poorten.js';
import { TEAMWERKVOORRAAD_VELDEN, TeamwerkvoorraadBekijken } from './teamwerkvoorraad-bekijken.js';
import { WerkvoorraadBekijken } from './werkvoorraad-bekijken.js';
import { geenOpenKennisgevingen } from './open-kennisgevingen.testhulp.js';

// R-027 De beslistermijn in werkvoorraad en teamwerkvoorraad (docs/context/wmo-aanvraag/regels.md; besluit 8 van
// briefing E). Concept-cases GC-141, GC-142, GC-143 en GC-157 (docs/context/wmo-aanvraag/golden-cases/). Gemeente
// Vlietdorp; ID's synthetisch [A]. M-1: meldingsdatum 2027-01-11, einde onderzoekstermijn 2027-02-22, verslag verstrekt
// op 2027-02-01, aanvraag op 2027-02-08 met einde beslistermijn 2027-02-22.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const FATIMA = { id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] };
const TARA = { id: 'T-1', gemeente: vlietdorp, rollen: ['teamleider', 'toetser', 'besluitvormer'] };
const d = kalenderdatum;

const M1: MeldingGegevens = {
  id: 'M-1',
  zaaknummer: '2027-000001',
  meldingsdatum: '2027-01-11',
  toegewezenAan: 'C-15',
  status: 'in behandeling',
  team: 'T-V1',
  eersteVerstrekking: '2027-02-01T09:00:00.000Z',
  aanvraagdatum: '2027-02-08',
};
const M2: MeldingGegevens = {
  id: 'M-2',
  zaaknummer: '2027-000002',
  meldingsdatum: '2027-01-18',
  toegewezenAan: 'C-15',
  status: 'in behandeling',
  team: 'T-V1',
  eersteVerstrekking: null,
  aanvraagdatum: null,
};
const M3: MeldingGegevens = {
  id: 'M-3',
  zaaknummer: '2027-000003',
  meldingsdatum: '2027-01-11',
  toegewezenAan: 'C-15',
  status: 'in behandeling',
  team: 'T-V1',
  eersteVerstrekking: '2027-02-02T09:00:00.000Z',
  aanvraagdatum: null,
};

function opzet(meldingen: MeldingGegevens[], eersteVerstrekking: string | null = '2027-02-01T09:00:00.000Z') {
  const audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  const lezer = {
    signaalgrenzen: async () => [],
    toegewezenAan: async (_g: GemeenteId, consulent: string) => meldingen.filter((m) => m.toegewezenAan === consulent),
    haal: async (_g: GemeenteId, id: string) => meldingen.find((m) => m.id === id),
    bijTeams: async (_g: GemeenteId, teams: readonly string[]) => meldingen.filter((m) => teams.includes(m.team)),
  };
  const schrijver = {
    schrijf: async (gemeente: GemeenteId, regel: AuditRegel) => void audit.push({ gemeente, regel }),
  };
  const teams = {
    lidmaatschappenVan: async (_g: GemeenteId, medewerker: string) =>
      medewerker === TARA.id ? [{ team: 'T-V1', rol: 'teamleider' as const }] : [],
  };
  const vandaag = () => d('2027-02-09');
  return {
    audit,
    werkvoorraad: new WerkvoorraadBekijken(lezer, schrijver, vandaag),
    teamwerkvoorraad: new TeamwerkvoorraadBekijken(
      teams,
      lezer,
      schrijver,
      vandaag,
      geenOpenKennisgevingen,
      () => '2027-02-09T09:00:00.000Z',
    ),
    inzien: new MeldingInzien(lezer, schrijver, vandaag, {
      // Synthetische hulpvraag; in de lijsten mag ze niet voorkomen.
      inhoud: async () => ({
        cliënt: null,
        reactietijden: [],
        correctietijden: [],
        documenttijden: [],
        hulpvraag: 'Synthetische hulpvraag',
        eersteVerstrekking,
        toewijzingen: [],
        taken: [],
      }),
    }),
  };
}

describe('R-027 de lopende termijn in de werkvoorraad', () => {
  it('alleen het detail geeft de aanvraagdatum vanaf de ontvangstdag, ook zonder berekenbare einddatum', async () => {
    const ver = {
      ...M1,
      id: 'M-9',
      zaaknummer: '2027-000009',
      meldingsdatum: '2028-10-02',
      aanvraagdatum: '2028-12-20',
    };
    const { inzien, werkvoorraad } = opzet([M1, M2, ver]);
    expect(await inzien.inzien(FATIMA, 'M-1', d('2027-02-07'))).toMatchObject({ aanvraagdatum: null });
    expect(await inzien.inzien(FATIMA, 'M-1', d('2027-02-08'))).toMatchObject({ aanvraagdatum: '2027-02-08' });
    expect(await inzien.inzien(FATIMA, 'M-2')).toMatchObject({ aanvraagdatum: null });
    expect(await inzien.inzien(FATIMA, 'M-9', d('2028-12-21'))).toMatchObject({
      aanvraagdatum: '2028-12-20',
      einddatum: null,
    });
    for (const regel of (await werkvoorraad.voor(FATIMA, d('2027-02-09'))).meldingen) {
      expect(regel).not.toHaveProperty('aanvraagdatum');
    }
  });

  it('ook met een aanvraag blijft de melding afgeschermd en bevat de audit alleen de raadpleging', async () => {
    const { inzien, audit } = opzet([M1]);
    for (const medewerker of [TARA, { ...FATIMA, id: 'C-16' }]) {
      await expect(inzien.inzien(medewerker, 'M-1')).rejects.toBeInstanceOf(MeldingNietGevonden);
    }
    expect(await inzien.inzien(FATIMA, 'M-1')).toMatchObject({ aanvraagdatum: '2027-02-08' });
    const vast = { actortype: 'medewerker', objecttype: 'melding', objectId: 'M-1', doel: 'onderzoek' };
    expect(audit.map((a) => a.regel)).toEqual([
      { ...vast, actor: TARA.id, handeling: 'raadplegen geweigerd' },
      { ...vast, actor: 'C-16', handeling: 'raadplegen geweigerd' },
      { ...vast, actor: FATIMA.id, handeling: 'raadplegen' },
    ]);
  });

  it('GC-141: de termijnstatus van de beslistermijn op de vijf grenzen', async () => {
    const { werkvoorraad } = opzet([M1]);
    const grenzen = [
      { peildatum: '2027-02-16', termijnstatus: 'ruim', resterendeDagen: 6 },
      { peildatum: '2027-02-17', termijnstatus: 'let op', resterendeDagen: 5 },
      { peildatum: '2027-02-21', termijnstatus: 'let op', resterendeDagen: 1 },
      { peildatum: '2027-02-22', termijnstatus: 'vandaag', resterendeDagen: 0 },
      { peildatum: '2027-02-23', termijnstatus: 'verstreken', resterendeDagen: -1 },
    ];

    for (const { peildatum, termijnstatus, resterendeDagen } of grenzen) {
      const [regel] = (await werkvoorraad.voor(FATIMA, d(peildatum))).meldingen;

      expect(regel, peildatum).toMatchObject({
        id: 'M-1',
        termijn: 'beslistermijn',
        einddatum: '2027-02-22',
        termijnstatus,
        resterendeDagen,
      });
      expect(regel?.uitleg).toContain('twee weken na de aanvraag van 8 februari 2027');
    }
  });

  it('GC-142: een melding met een aanvraag komt omhoog; onderzoek uitgevoerd zonder aanvraag blijft onderaan', async () => {
    const { werkvoorraad } = opzet([M3, M2, M1]);

    const lijst = (await werkvoorraad.voor(FATIMA, d('2027-02-09'))).meldingen;

    expect(lijst.map((m) => m.id)).toEqual(['M-1', 'M-2', 'M-3']);
    expect(lijst[0]).toMatchObject({
      termijn: 'beslistermijn',
      einddatum: '2027-02-22',
      termijnstatus: 'ruim',
      resterendeDagen: 13,
    });
    expect(lijst[1]).toMatchObject({
      termijn: 'onderzoekstermijn',
      einddatum: '2027-03-01',
      termijnstatus: 'ruim',
      resterendeDagen: 20,
    });
    expect(lijst[2]).toMatchObject({ termijn: 'onderzoekstermijn', termijnstatus: 'onderzoek uitgevoerd' });
  });

  it('met een peildatum vóór de aanvraag loopt nog de onderzoekstermijn (ADR-0015)', async () => {
    const { werkvoorraad } = opzet([M1]);

    const [regel] = (await werkvoorraad.voor(FATIMA, d('2027-02-05'))).meldingen;

    expect(regel).toMatchObject({ termijn: 'onderzoekstermijn', termijnstatus: 'onderzoek uitgevoerd' });
  });

  it('GC-143: de teamleider ziet de beslistermijn met de vaste velden, zonder inhoud, met één auditregel', async () => {
    const { teamwerkvoorraad, audit } = opzet([{ ...M1, ...{ voorziening: 'hulp bij het huishouden' } }]);

    const uitkomst = await teamwerkvoorraad.voor(TARA, d('2027-02-17'));

    expect(uitkomst.meldingen).toHaveLength(1);
    const [regel] = uitkomst.meldingen;
    expect(regel).toMatchObject({
      id: 'M-1',
      termijn: 'beslistermijn',
      einddatum: '2027-02-22',
      termijnstatus: 'let op',
      resterendeDagen: 5,
    });
    expect(Object.keys(regel ?? {}).sort()).toEqual([...TEAMWERKVOORRAAD_VELDEN].sort());
    const antwoord = JSON.stringify(uitkomst);
    for (const gegeven of ['hulp bij het huishouden', 'Synthetische hulpvraag', 'Kees', 'de Hoop', 'P-1', 'V-1']) {
      expect(antwoord).not.toContain(gegeven);
    }
    expect(audit.map((a) => a.regel)).toEqual([
      {
        actor: 'T-1',
        actortype: 'medewerker',
        handeling: 'raadplegen',
        objecttype: 'melding',
        objectId: 'M-1',
        doel: 'termijnen bewaken',
      },
    ]);
  });

  it('na "ziet af" en zonder aanvraag blijft de melding staan, met onderzoek uitgevoerd (GC-157)', async () => {
    const { werkvoorraad } = opzet([{ ...M1, aanvraagdatum: null }]);

    const [regel] = (await werkvoorraad.voor(FATIMA, d('2027-03-08'))).meldingen;

    expect(regel).toMatchObject({
      id: 'M-1',
      status: 'in behandeling',
      termijn: 'onderzoekstermijn',
      termijnstatus: 'onderzoek uitgevoerd',
    });
  });

  it('een beslistermijn die eindigt buiten de feestdagentabel: de naam wel, geen einddatum of status, onderaan', async () => {
    const ver: MeldingGegevens = {
      ...M1,
      id: 'M-9',
      zaaknummer: '2027-000009',
      meldingsdatum: '2028-10-02',
      aanvraagdatum: '2028-12-20',
    };
    const { werkvoorraad } = opzet([ver, M2]);

    const lijst = (await werkvoorraad.voor(FATIMA, d('2028-12-21'))).meldingen;

    expect(lijst.map((m) => m.id)).toEqual(['M-2', 'M-9']);
    expect(lijst[1]).toMatchObject({
      termijn: 'beslistermijn',
      einddatum: null,
      termijnstatus: null,
      resterendeDagen: null,
    });
    expect(lijst[1]?.uitleg).toContain('2029');
  });
});

describe('R-092 van wmo-aanvraag: een gesloten zaak', () => {
  it('staat niet in de werkvoorraad of de teamwerkvoorraad, tenzij er na het sluiten nog een taak bij kwam', async () => {
    const dicht = { ...M1, gesloten: true };
    const { werkvoorraad, teamwerkvoorraad } = opzet([dicht, M2]);
    expect((await werkvoorraad.voor(FATIMA)).meldingen.map((m) => m.id)).toEqual(['M-2']);
    expect((await teamwerkvoorraad.voor(TARA)).meldingen.map((m) => m.id)).toEqual(['M-2']);

    const metTaak = opzet([{ ...dicht, openTaak: true }]);
    expect((await metTaak.teamwerkvoorraad.voor(TARA)).meldingen).toMatchObject([
      {
        id: 'M-1',
        status: 'gesloten',
        einddatum: null,
        termijnstatus: null,
        uitleg: expect.stringContaining('gesloten'),
      },
    ]);
  });

  it('de zaak zelf toont gesloten en geen termijn', async () => {
    const { inzien } = opzet([{ ...M1, gesloten: true }]);
    expect(await inzien.inzien(FATIMA, 'M-1')).toMatchObject({
      status: 'gesloten',
      termijn: 'beslistermijn',
      einddatum: null,
      termijnstatus: null,
      resterendeDagen: null,
    });
  });
});

describe('R-027 de zaak', () => {
  it('toont de beslistermijn als lopende termijn, en het einde van de onderzoekstermijn ernaast', async () => {
    const { inzien } = opzet([M1]);

    const zaak = await inzien.inzien(FATIMA, 'M-1', d('2027-02-17'));

    expect(zaak).toMatchObject({
      termijn: 'beslistermijn',
      einddatum: '2027-02-22',
      termijnstatus: 'let op',
      eindeOnderzoekstermijn: '2027-02-22',
      onderzoek: { dag: '2027-02-01', binnenTermijn: 'ja' },
    });
  });

  it('een overschreden onderzoekstermijn blijft zichtbaar in de zaak, ook als de beslistermijn loopt', async () => {
    // Het verslag is verstrekt op 2027-02-24, twee dagen na het einde van de onderzoekstermijn; aanvraag op 2027-02-25.
    const laat: MeldingGegevens = {
      ...M1,
      eersteVerstrekking: '2027-02-24T09:00:00.000Z',
      aanvraagdatum: '2027-02-25',
    };
    const { inzien, werkvoorraad } = opzet([laat], '2027-02-24T09:00:00.000Z');

    const zaak = await inzien.inzien(FATIMA, 'M-1', d('2027-02-26'));
    const [regel] = (await werkvoorraad.voor(FATIMA, d('2027-02-26'))).meldingen;

    expect(zaak).toMatchObject({
      termijn: 'beslistermijn',
      einddatum: '2027-03-11',
      eindeOnderzoekstermijn: '2027-02-22',
      onderzoek: { dag: '2027-02-24', binnenTermijn: 'nee' },
    });
    // In de lijst alleen de lopende termijn.
    expect(regel).toMatchObject({ termijn: 'beslistermijn', einddatum: '2027-03-11', termijnstatus: 'ruim' });
    expect(JSON.stringify(regel)).not.toContain('2027-02-22');
  });
});
