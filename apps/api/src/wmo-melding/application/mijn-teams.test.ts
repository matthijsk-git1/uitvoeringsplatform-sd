import { describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { type GemeenteId, parseGemeente } from '../../gemeente/gemeente.js';
import type { Teamrol } from '../domain/team.js';
import type { Regelversie } from '../domain/verdeelregel.js';
import { regelversie } from '../domain/verdeelregel.testhulp.js';
import { MIJN_TEAMS_VELDEN, MijnTeamsBekijken } from './mijn-teams-bekijken.js';
import type { MijnTeamsopslag, MijnTeamstransacties } from './poorten.js';
import { GeenTeamleider } from './teamwerkvoorraad-bekijken.js';

// ADR-0034: de eigen teams met hun consulenten. Een opslag in het geheugen, per gemeente gescheiden zoals de
// databases (ADR-0003). Synthetische ID's en namen.
const gemeenten = ['vlietdorp', 'heuvelstad'];
const vlietdorp = parseGemeente('vlietdorp', gemeenten);
const heuvelstad = parseGemeente('heuvelstad', gemeenten);

interface Gemeentedata {
  teams: { id: string; naam: string }[];
  leden: { team: string; medewerker: string; rol: Teamrol }[];
  namen: Record<string, string>;
  regels?: Record<string, Regelversie[]>;
}

function opzet(data: Partial<Record<string, Gemeentedata>>) {
  const audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  const transacties: { gemeente: GemeenteId; open: boolean }[] = [];
  const opslagVoor = (gemeente: GemeenteId): MijnTeamsopslag => {
    const d = data[gemeente] ?? { teams: [], leden: [], namen: {} };
    return {
      lidmaatschappenVan: async (medewerker) =>
        d.leden.filter((l) => l.medewerker === medewerker).map(({ team, rol }) => ({ team, rol })),
      teams: async (ids) => d.teams.filter((t) => ids.includes(t.id)),
      verdeelregels: async (team) => d.regels?.[team] ?? [],
      teamsMetTeamleider: async () =>
        d.teams.filter((t) => d.leden.some((l) => l.team === t.id && l.rol === 'teamleider')),
      ledenVan: async (teams) =>
        d.leden.filter((l) => teams.includes(l.team)).map((l) => ({ ...l, naam: d.namen[l.medewerker] ?? null })),
      schrijfAudit: async (regel) => {
        // Een auditregel hoort binnen de transactie van het lezen.
        expect(transacties.at(-1)).toEqual({ gemeente, open: true });
        audit.push({ gemeente, regel });
      },
    };
  };
  const transactie: MijnTeamstransacties = {
    binnen: async (gemeente, werk) => {
      const t = { gemeente, open: true };
      transacties.push(t);
      try {
        return await werk(opslagVoor(gemeente));
      } finally {
        t.open = false;
      }
    },
  };
  return { audit, transacties, mijnTeams: new MijnTeamsBekijken(transactie, () => '2026-11-16T09:00:00.000Z') };
}

const tara = { id: 'u-tara', gemeente: vlietdorp, rollen: ['teamleider'] };
const hanna = { id: 'u-hanna', gemeente: heuvelstad, rollen: ['teamleider'] };

const VLIETDORP: Gemeentedata = {
  teams: [
    { id: 'noord', naam: 'Team Noord' },
    { id: 'zuid', naam: 'Team Zuid' },
    { id: 'anker', naam: 'Team Anker' },
  ],
  leden: [
    { team: 'noord', medewerker: 'u-tara', rol: 'teamleider' },
    { team: 'noord', medewerker: 'u-fatima', rol: 'consulent' },
    { team: 'noord', medewerker: 'u-daan', rol: 'consulent' },
    { team: 'noord', medewerker: 'u-zonder-naam', rol: 'consulent' },
    // Alleen teamleider van Noord: geen consulent.
    { team: 'noord', medewerker: 'u-tweede-leider', rol: 'teamleider' },
    // Tara is in Zuid alleen consulent: dat maakt haar geen teamleider van Zuid (T5).
    { team: 'zuid', medewerker: 'u-tara', rol: 'consulent' },
    { team: 'zuid', medewerker: 'u-iemand', rol: 'consulent' },
    { team: 'anker', medewerker: 'u-tara', rol: 'teamleider' },
  ],
  namen: {
    'u-tara': 'Tara Synthetisch',
    'u-fatima': 'Fatima Synthetisch',
    'u-daan': 'Daan Synthetisch',
    'u-tweede-leider': 'Tweede Synthetisch',
    'u-iemand': 'Iemand Synthetisch',
  },
};

const HEUVELSTAD: Gemeentedata = {
  // Hetzelfde team-ID als in Vlietdorp, met Tara's interne ID als teamleider: geen pad naar Vlietdorp of terug.
  teams: [{ id: 'noord', naam: 'Team Noord (Heuvelstad)' }],
  leden: [
    { team: 'noord', medewerker: 'u-hanna', rol: 'teamleider' },
    { team: 'noord', medewerker: 'u-tara', rol: 'teamleider' },
    { team: 'noord', medewerker: 'u-iris', rol: 'consulent' },
  ],
  namen: { 'u-iris': 'Iris Synthetisch' },
};

describe('mijn teams bekijken (ADR-0034)', () => {
  it('de teams waarvan tara teamleider is, op naam, met de consulenten op naam en zonder naam achteraan', async () => {
    const { mijnTeams } = opzet({ vlietdorp: VLIETDORP, heuvelstad: HEUVELSTAD });

    expect(await mijnTeams.voor(tara)).toEqual({
      teams: [
        {
          id: 'anker',
          naam: 'Team Anker',
          verdeling: 'geen',
          consulenten: [],
          andereTeams: [{ id: 'noord', naam: 'Team Noord' }],
        },
        {
          id: 'noord',
          naam: 'Team Noord',
          verdeling: 'geen',
          consulenten: [
            { id: 'u-daan', naam: 'Daan Synthetisch' },
            { id: 'u-fatima', naam: 'Fatima Synthetisch' },
            { id: 'u-zonder-naam', naam: null },
          ],
          andereTeams: [{ id: 'anker', naam: 'Team Anker' }],
        },
      ],
    });
  });

  it('per team hoe het vandaag verdeelt, niet wat nog moet ingaan (R-076)', async () => {
    const regels = {
      noord: [regelversie(1, 'caseload', '2026-11-16'), regelversie(2, 'geen', '2026-11-17')],
      anker: [regelversie(1, 'caseload', '2026-11-17')],
    };
    const { mijnTeams } = opzet({ vlietdorp: { ...VLIETDORP, regels } });

    expect((await mijnTeams.voor(tara)).teams.map((t) => [t.id, t.verdeling])).toEqual([
      ['anker', 'geen'],
      ['noord', 'caseload'],
    ]);
  });

  it('Zuid niet: daar is tara alleen consulent (R-022, T5)', async () => {
    const { mijnTeams } = opzet({ vlietdorp: VLIETDORP });

    expect((await mijnTeams.voor(tara)).teams.map((t) => t.id)).not.toContain('zuid');
  });

  it('een melding kan naar elk ander team met een teamleider, ook een waarvan tara geen lid is; niet naar Zuid (AUD-017)', async () => {
    const oost = { id: 'oost', naam: 'Team Oost' };
    const { mijnTeams } = opzet({
      vlietdorp: {
        ...VLIETDORP,
        teams: [...VLIETDORP.teams, oost],
        leden: [...VLIETDORP.leden, { team: 'oost', medewerker: 'u-iemand', rol: 'teamleider' }],
      },
    });

    const noord = (await mijnTeams.voor(tara)).teams.find((t) => t.id === 'noord');

    // Zuid heeft geen teamleider: daar ziet niemand de melding.
    expect(noord?.andereTeams).toEqual([{ id: 'anker', naam: 'Team Anker' }, oost]);
  });

  it('wie alleen teamleider is, staat niet bij de consulenten; tara zelf ook niet', async () => {
    const { mijnTeams } = opzet({ vlietdorp: VLIETDORP });

    const noord = (await mijnTeams.voor(tara)).teams.find((t) => t.id === 'noord');
    const ids = noord?.consulenten.map((c) => c.id) ?? [];

    expect(ids).not.toContain('u-tweede-leider');
    expect(ids).not.toContain('u-tara');
  });

  it('elk team en elke consulent heeft precies de vaste velden', async () => {
    const { mijnTeams } = opzet({ vlietdorp: VLIETDORP });

    const antwoord = await mijnTeams.voor(tara);

    expect(Object.keys(antwoord).sort()).toEqual([...MIJN_TEAMS_VELDEN.antwoord].sort());
    expect(antwoord.teams.length).toBeGreaterThan(0);
    for (const team of antwoord.teams) {
      expect(Object.keys(team).sort()).toEqual([...MIJN_TEAMS_VELDEN.team].sort());
      for (const consulent of team.consulenten) {
        expect(Object.keys(consulent).sort()).toEqual([...MIJN_TEAMS_VELDEN.consulent].sort());
      }
      for (const ander of team.andereTeams) expect(Object.keys(ander)).toEqual(MIJN_TEAMS_VELDEN.anderTeam);
    }
  });

  it('de vaste velden zelf: een veld erbij laat deze test falen (zoals T4)', () => {
    expect(MIJN_TEAMS_VELDEN).toEqual({
      antwoord: ['teams'],
      team: ['id', 'naam', 'verdeling', 'consulenten', 'andereTeams'],
      consulent: ['id', 'naam'],
      anderTeam: ['id', 'naam'],
    });
  });

  it('één auditregel raadplegen per team in het antwoord, objecttype team, doel werk verdelen, in Vlietdorp', async () => {
    const { mijnTeams, audit } = opzet({ vlietdorp: VLIETDORP, heuvelstad: HEUVELSTAD });

    await mijnTeams.voor(tara);

    expect(audit).toEqual(
      ['anker', 'noord'].map((objectId) => ({
        gemeente: 'vlietdorp',
        regel: {
          actor: 'u-tara',
          actortype: 'medewerker',
          handeling: 'raadplegen',
          objecttype: 'team',
          objectId,
          doel: 'werk verdelen',
        },
      })),
    );
  });

  it('hanna in Heuvelstad krijgt alleen het team van Heuvelstad, in één transactie in Heuvelstad', async () => {
    const { mijnTeams, audit, transacties } = opzet({ vlietdorp: VLIETDORP, heuvelstad: HEUVELSTAD });

    expect(await mijnTeams.voor(hanna)).toEqual({
      teams: [
        {
          id: 'noord',
          naam: 'Team Noord (Heuvelstad)',
          verdeling: 'geen',
          consulenten: [{ id: 'u-iris', naam: 'Iris Synthetisch' }],
          andereTeams: [],
        },
      ],
    });
    expect(transacties.map((t) => t.gemeente)).toEqual(['heuvelstad']);
    expect(audit.map((a) => a.gemeente)).toEqual(['heuvelstad']);
  });

  it('een teamleider zonder team: een lege lijst, geen auditregel (T6)', async () => {
    const { mijnTeams, audit } = opzet({ vlietdorp: VLIETDORP });

    expect(await mijnTeams.voor({ id: 'u-nieuw', gemeente: vlietdorp, rollen: ['teamleider'] })).toEqual({
      teams: [],
    });
    expect(audit).toEqual([]);
  });

  it.each([
    ['een consulent, ook met een lidmaatschap als teamleider (rol én relatie)', 'u-tara', ['consulent']],
    ['een inwoner', 'u-tara', ['inwoner']],
    ['zonder rollen', 'u-tara', []],
  ])('%s: geweigerd, zonder auditregel en zonder te lezen', async (_omschrijving, id, rollen) => {
    const { mijnTeams, audit, transacties } = opzet({ vlietdorp: VLIETDORP });

    await expect(mijnTeams.voor({ id, gemeente: vlietdorp, rollen })).rejects.toBeInstanceOf(GeenTeamleider);
    expect(audit).toEqual([]);
    expect(transacties).toEqual([]);
  });
});
