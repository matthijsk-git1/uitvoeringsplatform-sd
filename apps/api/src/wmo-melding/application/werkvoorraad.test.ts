import { describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { type GemeenteId, parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { MeldingInzien, MeldingNietGevonden } from './melding-inzien.js';
import type { MeldingGegevens } from './poorten.js';
import { GeenConsulent, WerkvoorraadBekijken } from './werkvoorraad-bekijken.js';

const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const fatima = { id: 'u-fatima', gemeente: vlietdorp, rollen: ['consulent'] };
const daan = { id: 'u-daan', gemeente: vlietdorp, rollen: ['consulent'] };
// Teamleider zonder rol consulent; M-6 is (in strijd met de praktijk) aan haar toegewezen, om de
// rolcontrole los van de toewijzing te testen (ADR-0020).
const tara = { id: 'u-tara', gemeente: vlietdorp, rollen: ['teamleider'] };

// Synthetische meldingen zoals in de specificatie.
const meldingen: MeldingGegevens[] = [
  {
    id: 'M-1',
    zaaknummer: '2027-000001',
    meldingsdatum: '2026-11-02',
    toegewezenAan: 'u-fatima',
    status: 'nieuw',
    team: 'standaard',
  },
  {
    id: 'M-2',
    zaaknummer: '2027-000002',
    meldingsdatum: '2026-11-02',
    toegewezenAan: 'u-daan',
    status: 'nieuw',
    team: 'standaard',
  },
  {
    id: 'M-3',
    zaaknummer: '2027-000003',
    meldingsdatum: '2026-10-12',
    toegewezenAan: 'u-fatima',
    status: 'in behandeling',
    team: 'standaard',
  },
  {
    id: 'M-6',
    zaaknummer: '2027-000006',
    meldingsdatum: '2026-11-02',
    toegewezenAan: 'u-tara',
    status: 'nieuw',
    team: 'standaard',
  },
];

function opzet(extra: MeldingGegevens[] = []) {
  const alle = [...meldingen, ...extra];
  const audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  const lezer = {
    signaalgrenzen: async () => [],
    toegewezenAan: async (_gemeente: GemeenteId, consulent: string) =>
      alle.filter((m) => m.toegewezenAan === consulent),
    haal: async (_gemeente: GemeenteId, id: string) => alle.find((m) => m.id === id),
    bijTeams: async (_gemeente: GemeenteId, teams: readonly string[]) => alle.filter((m) => teams.includes(m.team)),
  };
  const schrijver = {
    schrijf: async (gemeente: GemeenteId, regel: AuditRegel) => void audit.push({ gemeente, regel }),
  };
  const vandaag = () => kalenderdatum('2026-11-16');
  return {
    audit,
    werkvoorraad: new WerkvoorraadBekijken(lezer, schrijver, vandaag),
    inzien: new MeldingInzien(lezer, schrijver, vandaag, {
      inhoud: async () => ({
        cliënt: null,
        reactietijden: [],
        correctietijden: [],
        documenttijden: [],
        hulpvraag: null,
        eersteVerstrekking: null,
        toewijzingen: [],
        taken: [],
      }),
    }),
  };
}

describe('werkvoorraad bekijken', () => {
  it('toont alleen de meldingen die aan de consulent zijn toegewezen, M-3 boven M-1', async () => {
    const { werkvoorraad } = opzet();

    const uitkomst = await werkvoorraad.voor(fatima, kalenderdatum('2026-11-16'));

    expect(uitkomst.peildatum).toBe('2026-11-16');
    expect(uitkomst.meldingen.map((m) => m.id)).toEqual(['M-3', 'M-1']);
  });

  it('geeft per melding einddatum, termijnstatus en uitleg (R-001, R-002)', async () => {
    const { werkvoorraad } = opzet();

    const [m3] = (await werkvoorraad.voor(fatima, kalenderdatum('2026-11-16'))).meldingen;

    expect(m3).toMatchObject({
      id: 'M-3',
      zaaknummer: '2027-000003',
      meldingsdatum: '2026-10-12',
      einddatum: '2026-11-23',
      termijnstatus: 'let op',
      resterendeDagen: 7,
    });
    expect(m3?.uitleg).toContain('zes weken na de melding van 12 oktober 2026');
  });

  describe('besluit 9: onderzoek uitgevoerd (R-002, R-003, R-013; concepten V-TS1 en V-TS2)', () => {
    // Zoals GC-063: M-7 van 2026-09-28 (einde 2026-11-09), verslag verstrekt op 2026-11-09 om 10:00 Nederlandse tijd.
    const uitgevoerd: MeldingGegevens = {
      id: 'M-7',
      zaaknummer: '2027-000007',
      meldingsdatum: '2026-09-28',
      toegewezenAan: 'u-fatima',
      status: 'in behandeling',
      team: 'standaard',
      eersteVerstrekking: '2026-11-09T09:00:00.000Z',
    };

    it('V-TS1: de melding blijft staan, met de status onderzoek uitgevoerd en het einde van de termijn', async () => {
      const { werkvoorraad } = opzet([uitgevoerd]);

      const regels = (await werkvoorraad.voor(fatima, kalenderdatum('2026-11-16'))).meldingen;

      expect(regels.find((m) => m.id === 'M-7')).toMatchObject({
        einddatum: '2026-11-09',
        termijnstatus: 'onderzoek uitgevoerd',
        resterendeDagen: null,
      });
    });

    it('V-TS2: onderaan, ook al eindigt de termijn het eerst', async () => {
      const { werkvoorraad } = opzet([uitgevoerd]);

      const regels = (await werkvoorraad.voor(fatima, kalenderdatum('2026-11-16'))).meldingen;

      expect(regels.map((m) => m.id)).toEqual(['M-3', 'M-1', 'M-7']);
    });

    it('met een peildatum vóór het verstrekken: de gewone status en volgorde', async () => {
      const { werkvoorraad } = opzet([uitgevoerd]);

      const regels = (await werkvoorraad.voor(fatima, kalenderdatum('2026-11-06'))).meldingen;

      expect(regels.map((m) => [m.id, m.termijnstatus])).toEqual([
        ['M-7', 'let op'],
        ['M-3', 'ruim'],
        ['M-1', 'ruim'],
      ]);
    });
  });

  it('schrijft een auditregel per getoonde melding, in de eigen gemeente, met doel', async () => {
    const { werkvoorraad, audit } = opzet();

    await werkvoorraad.voor(fatima, kalenderdatum('2026-11-16'));

    expect(audit).toEqual(
      ['M-3', 'M-1'].map((id) => ({
        gemeente: 'vlietdorp',
        regel: {
          actor: 'u-fatima',
          actortype: 'medewerker',
          handeling: 'raadplegen',
          objecttype: 'melding',
          objectId: id,
          doel: 'onderzoek',
        },
      })),
    );
  });

  it('geeft per melding de status (R-004)', async () => {
    const { werkvoorraad } = opzet();
    const lijst = (await werkvoorraad.voor(fatima, kalenderdatum('2026-11-16'))).meldingen;
    expect(lijst.map((m) => [m.id, m.status])).toEqual([
      ['M-3', 'in behandeling'],
      ['M-1', 'nieuw'],
    ]);
  });

  it('een afgeronde melding staat niet in de werkvoorraad en krijgt geen auditregel (R-004, S2)', async () => {
    const { werkvoorraad, audit } = opzet([
      {
        id: 'M-5',
        zaaknummer: '2027-000005',
        meldingsdatum: '2026-10-05',
        toegewezenAan: 'u-fatima',
        status: 'afgerond',
        team: 'standaard',
      },
    ]);
    const lijst = (await werkvoorraad.voor(fatima, kalenderdatum('2026-11-16'))).meldingen;
    expect(lijst.map((m) => m.id)).toEqual(['M-3', 'M-1']);
    expect(audit.map((a) => a.regel.objectId)).not.toContain('M-5');
  });

  it('de status verandert de termijn niet: in behandeling en nieuw met dezelfde datum, dezelfde einddatum (S6)', async () => {
    const { werkvoorraad } = opzet([
      {
        id: 'M-6',
        zaaknummer: '2027-000006',
        meldingsdatum: '2026-10-12',
        toegewezenAan: 'u-fatima',
        status: 'nieuw',
        team: 'standaard',
      },
    ]);
    const lijst = (await werkvoorraad.voor(fatima, kalenderdatum('2026-11-16'))).meldingen;
    const m3 = lijst.find((m) => m.id === 'M-3');
    const m6 = lijst.find((m) => m.id === 'M-6');
    expect([m3?.einddatum, m3?.termijnstatus]).toEqual(['2026-11-23', 'let op']);
    expect([m6?.einddatum, m6?.termijnstatus]).toEqual(['2026-11-23', 'let op']);
    expect(lijst.map((m) => m.id)).toEqual(['M-3', 'M-6', 'M-1']);
  });

  it('zonder rol consulent, ook met toegewezen meldingen: GeenConsulent, zonder auditregel (B1, zoals T6)', async () => {
    const { werkvoorraad, audit } = opzet();

    await expect(werkvoorraad.voor(tara, kalenderdatum('2026-11-16'))).rejects.toBeInstanceOf(GeenConsulent);
    await expect(werkvoorraad.voor({ ...fatima, rollen: [] }, kalenderdatum('2026-11-16'))).rejects.toBeInstanceOf(
      GeenConsulent,
    );
    expect(audit).toEqual([]);
  });

  it('gebruikt de klok als er geen peildatum is meegegeven', async () => {
    const { werkvoorraad } = opzet();

    expect((await werkvoorraad.voor(daan)).peildatum).toBe('2026-11-16');
  });

  it('een einde buiten de feestdagentabel: zonder einddatum en status, met uitleg, onderaan', async () => {
    const { werkvoorraad } = opzet([
      {
        id: 'M-9',
        zaaknummer: '2027-000009',
        meldingsdatum: '2028-11-25',
        toegewezenAan: 'u-fatima',
        status: 'nieuw',
        team: 'standaard',
      },
    ]);

    const lijst = (await werkvoorraad.voor(fatima, kalenderdatum('2026-11-16'))).meldingen;

    expect(lijst.map((m) => m.id)).toEqual(['M-3', 'M-1', 'M-9']);
    expect(lijst[2]).toMatchObject({ einddatum: null, termijnstatus: null, resterendeDagen: null });
    expect(lijst[2]?.uitleg).toContain('2029');
  });
});

describe('melding inzien', () => {
  it('een toegewezen melding: de gegevens en een auditregel met doel onderzoek', async () => {
    const { inzien, audit } = opzet();

    const melding = await inzien.inzien(fatima, 'M-1', kalenderdatum('2026-11-16'));

    expect(melding).toMatchObject({ id: 'M-1', einddatum: '2026-12-14', termijnstatus: 'ruim' });
    expect(audit).toEqual([
      {
        gemeente: 'vlietdorp',
        regel: {
          actor: 'u-fatima',
          actortype: 'medewerker',
          handeling: 'raadplegen',
          objecttype: 'melding',
          objectId: 'M-1',
          doel: 'onderzoek',
        },
      },
    ]);
  });

  it('een melding van een collega: geweigerd, met een auditregel raadplegen geweigerd', async () => {
    const { inzien, audit } = opzet();

    await expect(inzien.inzien(fatima, 'M-2')).rejects.toBeInstanceOf(MeldingNietGevonden);
    expect(audit).toEqual([
      {
        gemeente: 'vlietdorp',
        regel: {
          actor: 'u-fatima',
          actortype: 'medewerker',
          handeling: 'raadplegen geweigerd',
          objecttype: 'melding',
          objectId: 'M-2',
          doel: 'onderzoek',
        },
      },
    ]);
  });

  it('een onbekende melding: hetzelfde antwoord, ook met een auditregel', async () => {
    const { inzien, audit } = opzet();

    await expect(inzien.inzien(fatima, 'M-404')).rejects.toBeInstanceOf(MeldingNietGevonden);
    expect(audit.map((a) => a.regel.handeling)).toEqual(['raadplegen geweigerd']);
  });

  it('zonder rol consulent, ook als de melding aan je is toegewezen: hetzelfde antwoord, met een auditregel (ADR-0020)', async () => {
    const { inzien, audit } = opzet();

    await expect(inzien.inzien(tara, 'M-6')).rejects.toBeInstanceOf(MeldingNietGevonden);
    expect(audit).toEqual([
      {
        gemeente: 'vlietdorp',
        regel: {
          actor: 'u-tara',
          actortype: 'medewerker',
          handeling: 'raadplegen geweigerd',
          objecttype: 'melding',
          objectId: 'M-6',
          doel: 'onderzoek',
        },
      },
    ]);
  });
});
