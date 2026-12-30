import { describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { type GemeenteId, parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { afgerond, type Poging } from '../../kennisgeving/domain/kennisgeving.js';
import type { Lidmaatschap } from '../domain/team.js';
import type { MeldingGegevens } from './poorten.js';
import { GeenTeamleider, TEAMWERKVOORRAAD_VELDEN, TeamwerkvoorraadBekijken } from './teamwerkvoorraad-bekijken.js';
import { zaaknummerBij } from '../../testhulp/zaaknummer.testhulp.js';

// Synthetische gegevens zoals in teamwerkvoorraad.feature; vaste peildatum.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const tara = { id: 'u-tara', gemeente: vlietdorp, rollen: ['teamleider'] };
const peildatum = kalenderdatum('2026-11-16');

const NU = '2026-11-16T09:00:00.000Z';

const meldingen: MeldingGegevens[] = [
  {
    id: 'M-1',
    zaaknummer: '2027-000001',
    meldingsdatum: '2026-11-02',
    toegewezenAan: 'u-fatima',
    status: 'nieuw',
    team: 'noord',
  },
  {
    id: 'M-3',
    zaaknummer: '2027-000003',
    meldingsdatum: '2026-10-12',
    toegewezenAan: null,
    status: 'nieuw',
    team: 'noord',
  },
  {
    id: 'M-4',
    zaaknummer: '2027-000004',
    meldingsdatum: '2026-10-05',
    toegewezenAan: 'u-daan',
    status: 'afgerond',
    team: 'noord',
  },
  {
    id: 'M-5',
    zaaknummer: '2027-000005',
    meldingsdatum: '2026-10-12',
    toegewezenAan: null,
    status: 'nieuw',
    team: 'zuid',
  },
  // Zoals GC-063: verslag verstrekt op 2026-11-09 (besluit 9, concepten V-TS1 en V-TS2).
  {
    id: 'M-7',
    zaaknummer: '2027-000007',
    meldingsdatum: '2026-09-28',
    toegewezenAan: 'u-daan',
    status: 'in behandeling',
    team: 'noord',
    eersteVerstrekking: '2026-11-09T09:00:00.000Z',
  },
];

/** Een bericht bij een melding, met de pogingen van de kennisgever. */
interface BerichtMetPogingen {
  readonly zaak: string;
  readonly team: string;
  readonly toegankelijkOp: string;
  pogingen: readonly Poging[];
}

function opzet(lidmaatschappen: Record<string, Lidmaatschap[]>, berichten: BerichtMetPogingen[] = []) {
  const audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  const gevraagdeTeams: (readonly string[])[] = [];
  const teams = {
    lidmaatschappenVan: async (_gemeente: GemeenteId, medewerker: string) => lidmaatschappen[medewerker] ?? [],
  };
  const lezer = {
    signaalgrenzen: async () => [],
    toegewezenAan: async () => [],
    haal: async () => undefined,
    bijTeams: async (_gemeente: GemeenteId, gevraagd: readonly string[]) => {
      gevraagdeTeams.push(gevraagd);
      return meldingen.filter((m) => gevraagd.includes(m.team));
    },
  };
  const schrijver = {
    schrijf: async (gemeente: GemeenteId, regel: AuditRegel) => void audit.push({ gemeente, regel }),
  };
  return {
    audit,
    gevraagdeTeams,
    teamwerkvoorraad: new TeamwerkvoorraadBekijken(
      teams,
      lezer,
      schrijver,
      () => peildatum,
      {
        openKennisgevingen: async (_gemeente, gevraagd) =>
          berichten
            .filter((b) => gevraagd.includes(b.team) && !afgerond(b.pogingen))
            .map((b) => ({ ...b, zaaknummer: zaaknummerBij(b.zaak) })),
      },
      () => NU,
    ),
  };
}

const taraLeidtNoord = { 'u-tara': [{ team: 'noord', rol: 'teamleider' as const }] };

describe('teamwerkvoorraad bekijken (ADR-0020, besluiten-teamleider T4 t/m T6)', () => {
  it('de niet-afgeronde meldingen van het eigen team, ook als ze aan niemand zijn toegewezen, op volgorde van de termijn', async () => {
    const { teamwerkvoorraad } = opzet(taraLeidtNoord);

    const { meldingen: regels } = await teamwerkvoorraad.voor(tara, peildatum);

    expect(regels.map((r) => [r.id, r.team, r.toegewezenAan])).toEqual([
      ['M-3', 'noord', null],
      ['M-1', 'noord', 'u-fatima'],
      // V-TS2: een uitgevoerd onderzoek onderaan.
      ['M-7', 'noord', 'u-daan'],
    ]);
  });

  it('een afgeronde melding staat er alleen in zolang ze een open taak heeft, onderaan en zonder termijn (ADR-0038, optie 6A)', async () => {
    // Afgerond na het bekendmaken van het besluit, met een open taak (zoals `retourbericht`).
    meldingen.push({
      id: 'M-8',
      zaaknummer: '2027-000008',
      meldingsdatum: '2026-09-21',
      toegewezenAan: 'u-fatima',
      status: 'afgerond',
      team: 'noord',
      eersteVerstrekking: '2026-10-19T09:00:00.000Z',
      aanvraagdatum: '2026-10-26',
      openTaak: true,
    });
    try {
      const { teamwerkvoorraad, audit } = opzet(taraLeidtNoord);

      const { meldingen: regels } = await teamwerkvoorraad.voor(tara, peildatum);

      // M-4 is afgerond zonder taak; M-8 is afgerond met een open taak en kan dus nog worden herverdeeld.
      expect(regels.map((r) => r.id)).toEqual(['M-3', 'M-1', 'M-7', 'M-8']);
      expect(regels.at(-1)).toMatchObject({
        id: 'M-8',
        status: 'afgerond',
        toegewezenAan: 'u-fatima',
        einddatum: null,
        termijnstatus: null,
        resterendeDagen: null,
      });
      expect(regels.at(-1)?.uitleg).toContain('nog een taak open');
      expect(Object.keys(regels.at(-1) ?? {}).sort()).toEqual([...TEAMWERKVOORRAAD_VELDEN].sort());
      expect(audit.filter((a) => a.regel.objectId === 'M-8')).toHaveLength(1);
    } finally {
      meldingen.pop();
    }
  });

  it('V-TS1: een melding met een uitgevoerd onderzoek heeft de status onderzoek uitgevoerd, net als bij de consulent', async () => {
    const { teamwerkvoorraad } = opzet(taraLeidtNoord);

    const m7 = (await teamwerkvoorraad.voor(tara, peildatum)).meldingen.find((r) => r.id === 'M-7');

    expect(m7).toMatchObject({ einddatum: '2026-11-09', termijnstatus: 'onderzoek uitgevoerd', resterendeDagen: null });
  });

  it('per melding termijnstatus en uitleg, net als bij de consulent (R-001, R-002)', async () => {
    const { teamwerkvoorraad } = opzet(taraLeidtNoord);

    const m3 = (await teamwerkvoorraad.voor(tara, peildatum)).meldingen.find((r) => r.id === 'M-3');

    expect(m3).toMatchObject({ einddatum: '2026-11-23', termijnstatus: 'let op' });
    expect(m3?.uitleg).toContain('zes weken na de melding');
  });

  it('elke regel heeft precies de vaste velden, zodat er niet ongemerkt gegevens bij komen', async () => {
    const { teamwerkvoorraad } = opzet(taraLeidtNoord);

    const { meldingen: regels } = await teamwerkvoorraad.voor(tara, peildatum);

    expect(regels.length).toBeGreaterThan(0);
    for (const regel of regels) expect(Object.keys(regel).sort()).toEqual([...TEAMWERKVOORRAAD_VELDEN].sort());
  });

  it('een auditregel per getoonde melding, in de eigen gemeente, met doel termijnen bewaken', async () => {
    const { teamwerkvoorraad, audit } = opzet(taraLeidtNoord);

    await teamwerkvoorraad.voor(tara, peildatum);

    expect(audit).toEqual(
      ['M-3', 'M-1', 'M-7'].map((objectId) => ({
        gemeente: 'vlietdorp',
        regel: {
          actor: 'u-tara',
          actortype: 'medewerker',
          handeling: 'raadplegen',
          objecttype: 'melding',
          objectId,
          doel: 'termijnen bewaken',
        },
      })),
    );
  });

  it('lid van een ander team met de rol consulent: die meldingen niet (T5)', async () => {
    const { teamwerkvoorraad, gevraagdeTeams } = opzet({
      'u-tara': [
        { team: 'noord', rol: 'teamleider' },
        { team: 'zuid', rol: 'consulent' },
      ],
    });

    const { meldingen: regels } = await teamwerkvoorraad.voor(tara, peildatum);

    expect(regels.map((r) => r.id)).not.toContain('M-5');
    expect(gevraagdeTeams).toEqual([['noord']]);
  });

  it('teamleider van meer teams: één lijst over die teams (T5)', async () => {
    const { teamwerkvoorraad } = opzet({
      'u-tara': [
        { team: 'noord', rol: 'teamleider' },
        { team: 'zuid', rol: 'teamleider' },
      ],
    });

    const { meldingen: regels } = await teamwerkvoorraad.voor(tara, peildatum);

    expect(regels.map((r) => [r.id, r.team])).toEqual([
      ['M-3', 'noord'],
      ['M-5', 'zuid'],
      ['M-1', 'noord'],
      ['M-7', 'noord'],
    ]);
  });

  it('teamleider van geen enkel team: een lege lijst, geen auditregel en geen vraag naar meldingen (T6)', async () => {
    const { teamwerkvoorraad, audit, gevraagdeTeams } = opzet({});

    expect(await teamwerkvoorraad.voor(tara, peildatum)).toEqual({
      peildatum,
      meldingen: [],
      emailNietVerstuurd: [],
    });
    expect(audit).toEqual([]);
    expect(gevraagdeTeams).toEqual([]);
  });

  it('zonder de rol teamleider in het token: geweigerd, ook met een lidmaatschap als teamleider (rol én relatie)', async () => {
    const { teamwerkvoorraad, audit } = opzet({ 'u-fatima': [{ team: 'noord', rol: 'teamleider' }] });

    await expect(
      teamwerkvoorraad.voor({ id: 'u-fatima', gemeente: vlietdorp, rollen: ['consulent'] }, peildatum),
    ).rejects.toBeInstanceOf(GeenTeamleider);
    expect(audit).toEqual([]);
  });

  it('gebruikt de klok als er geen peildatum is meegegeven', async () => {
    const { teamwerkvoorraad } = opzet(taraLeidtNoord);

    expect((await teamwerkvoorraad.voor(tara)).peildatum).toBe('2026-11-16');
  });

  describe('het signaal over e-mail die na 48 uur nog niet weg is (R-021; ADR-0031, aanvulling 2026-12-25)', () => {
    const mislukt = (tijdstip: string): Poging => ({ uitkomst: 'mislukt', tijdstip });
    const bericht = (zaak: string, toegankelijkOp: string, pogingen: readonly Poging[], team = 'noord') => ({
      zaak,
      team,
      toegankelijkOp,
      pogingen,
    });

    it('GC-234: het oudste bericht eerst, ook van een afgeronde melding, met één auditregel per melding, zolang het speelt', async () => {
      const m1 = bericht('M-1', '2026-11-14T08:59:00.000Z', [mislukt('2026-11-16T08:58:00.000Z')]);
      const { teamwerkvoorraad, audit } = opzet(taraLeidtNoord, [
        m1,
        bericht('M-2', '2026-11-14T09:00:00.000Z', [mislukt('2026-11-16T08:58:00.000Z')]),
        // De kennisgever staat stil: nog geen enkele poging.
        bericht('M-3', '2026-11-12T10:00:00.000Z', []),
        bericht('M-4', '2026-11-12T10:00:00.000Z', [
          mislukt('2026-11-12T10:01:00.000Z'),
          mislukt('2026-11-12T10:06:00.000Z'),
          { uitkomst: 'verstuurd', tijdstip: '2026-11-12T10:11:00.000Z' },
        ]),
        bericht('M-5', '2026-11-12T10:00:00.000Z', [
          { uitkomst: 'niet verstuurd', tijdstip: '2026-11-12T10:01:00.000Z' },
        ]),
      ]);

      const eerste = await teamwerkvoorraad.voor(tara, peildatum);

      expect(eerste.emailNietVerstuurd).toEqual([
        { id: 'M-3', zaaknummer: '2027-000003' },
        { id: 'M-1', zaaknummer: '2027-000001' },
      ]);
      const nummers = eerste.emailNietVerstuurd.map((z) => z.id);
      for (const id of ['M-2', 'M-4', 'M-5']) expect(nummers).not.toContain(id);
      expect(audit.map((a) => [a.regel.handeling, a.regel.doel])).toEqual(
        audit.map(() => ['raadplegen', 'termijnen bewaken']),
      );
      for (const id of ['M-3', 'M-1']) expect(audit.filter((a) => a.regel.objectId === id)).toHaveLength(1);

      m1.pogingen = [...m1.pogingen, { uitkomst: 'verstuurd', tijdstip: '2026-11-16T09:03:00.000Z' }];
      expect((await teamwerkvoorraad.voor(tara, peildatum)).emailNietVerstuurd.map((z) => z.id)).toEqual(['M-3']);
    });

    it('een melding die niet in de lijst staat, krijgt door het signaal ook een auditregel', async () => {
      // M-4 is afgerond zonder open taak en staat dus niet in de lijst.
      const { teamwerkvoorraad, audit } = opzet(taraLeidtNoord, [bericht('M-4', '2026-11-12T10:00:00.000Z', [])]);

      const { meldingen: regels, emailNietVerstuurd } = await teamwerkvoorraad.voor(tara, peildatum);

      expect(regels.map((r) => r.id)).not.toContain('M-4');
      expect(emailNietVerstuurd.map((z) => z.id)).toEqual(['M-4']);
      expect(audit.map((a) => a.regel.objectId)).toEqual(['M-3', 'M-1', 'M-7', 'M-4']);
    });

    it('twee late berichten bij één melding geven één nummer; een ander team telt niet mee', async () => {
      const { teamwerkvoorraad } = opzet(taraLeidtNoord, [
        bericht('M-1', '2026-11-13T10:00:00.000Z', []),
        bericht('M-1', '2026-11-12T10:00:00.000Z', []),
        bericht('M-5', '2026-11-12T10:00:00.000Z', [], 'zuid'),
      ]);

      expect((await teamwerkvoorraad.voor(tara, peildatum)).emailNietVerstuurd.map((z) => z.id)).toEqual(['M-1']);
    });
  });
});
