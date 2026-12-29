import 'reflect-metadata';
import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { ROLLEN } from '../../authenticatie/decorators.js';
import { type GemeenteId, parseGemeente } from '../../gemeente/gemeente.js';
import { MijnTeamsController } from '../adapters/http/mijn-teams.controller.js';
import type { Teamrol } from '../domain/team.js';
import type { Regelversie } from '../domain/verdeelregel.js';
import { regelversie } from '../domain/verdeelregel.testhulp.js';
import { MIJN_TEAMS_VELDEN, MijnTeamsBekijken } from './mijn-teams-bekijken.js';
import type { MijnTeamsopslag, MijnTeamstransacties } from './poorten.js';

// Golden cases voor de eigen teams (R-022, ADR-0034), met de use case en een opslag in het geheugen per gemeente,
// gescheiden zoals de databases (ADR-0003), zoals in mijn-teams.test.ts. Synthetische ID's en namen uit de cases.
const namen = ['vlietdorp', 'heuvelstad'];
const vlietdorp = parseGemeente('vlietdorp', namen);
const heuvelstad = parseGemeente('heuvelstad', namen);

interface Gemeentedata {
  teams: { id: string; naam: string }[];
  leden: { team: string; medewerker: string; rol: Teamrol }[];
  namen: Record<string, string>;
  regels?: Record<string, Regelversie[]>;
}

function opzet(data: Partial<Record<string, Gemeentedata>>) {
  const audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  const transacties: GemeenteId[] = [];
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
      schrijfAudit: async (regel) => void audit.push({ gemeente, regel }),
    };
  };
  const transactie: MijnTeamstransacties = {
    binnen: async (gemeente, werk) => {
      transacties.push(gemeente);
      return werk(opslagVoor(gemeente));
    },
  };
  return { audit, transacties, mijnTeams: new MijnTeamsBekijken(transactie, () => '2026-11-16T09:00:00.000Z') };
}

describe('mijn teams: golden cases (R-022, ADR-0034)', () => {
  // Was V-22 (R-022).
  it('GC-096: een teamleider ziet alleen de eigen teams met de consulenten van dát team, op naam', async () => {
    const { mijnTeams } = opzet({
      vlietdorp: {
        teams: [
          { id: 'T-V1', naam: 'Team Noord' },
          { id: 'T-V2', naam: 'Team Zuid' },
        ],
        leden: [
          { team: 'T-V1', medewerker: 'TL-1', rol: 'teamleider' },
          { team: 'T-V2', medewerker: 'TL-1', rol: 'consulent' },
          { team: 'T-V1', medewerker: 'C-15', rol: 'consulent' },
          { team: 'T-V1', medewerker: 'C-20', rol: 'consulent' },
          { team: 'T-V2', medewerker: 'C-25', rol: 'consulent' },
        ],
        namen: { 'TL-1': 'Tara', 'C-15': 'Fatima', 'C-20': 'Daan', 'C-25': 'Bram' },
        regels: { 'T-V1': [regelversie(1, 'caseload', null)] },
      },
    });

    const antwoord = await mijnTeams.voor({ id: 'TL-1', gemeente: vlietdorp, rollen: ['teamleider'] });

    expect(antwoord).toEqual({
      teams: [
        {
          id: 'T-V1',
          naam: 'Team Noord',
          verdeling: 'caseload',
          consulenten: [
            { id: 'C-20', naam: 'Daan' },
            { id: 'C-15', naam: 'Fatima' },
          ],
          andereTeams: [],
        },
      ],
    });
    const consulenten = antwoord.teams.flatMap((t) => t.consulenten.map((c) => c.id));
    expect(consulenten).not.toContain('TL-1');
    expect(consulenten).not.toContain('C-25');
    expect(antwoord.teams.map((t) => t.id)).not.toContain('T-V2');
    expect(Object.keys(antwoord).sort()).toEqual([...MIJN_TEAMS_VELDEN.antwoord].sort());
    for (const team of antwoord.teams) {
      expect(Object.keys(team).sort()).toEqual([...MIJN_TEAMS_VELDEN.team].sort());
      for (const consulent of team.consulenten) {
        expect(Object.keys(consulent).sort()).toEqual([...MIJN_TEAMS_VELDEN.consulent].sort());
      }
    }
  });

  // Was V-23 (R-022, R-005).
  it('GC-097: elk team dat de teamleider te zien krijgt, staat in de audittrail; een ander team niet', async () => {
    const { mijnTeams, audit } = opzet({
      vlietdorp: {
        teams: [
          { id: 'T-V1', naam: 'Team Noord' },
          { id: 'T-V2', naam: 'Team Zuid' },
          { id: 'T-V3', naam: 'Team Oost' },
        ],
        leden: [
          { team: 'T-V1', medewerker: 'TL-1', rol: 'teamleider' },
          { team: 'T-V3', medewerker: 'TL-1', rol: 'teamleider' },
          { team: 'T-V2', medewerker: 'TL-1', rol: 'consulent' },
          { team: 'T-V1', medewerker: 'C-15', rol: 'consulent' },
          { team: 'T-V2', medewerker: 'C-15', rol: 'consulent' },
        ],
        namen: {},
      },
    });

    const antwoord = await mijnTeams.voor({ id: 'TL-1', gemeente: vlietdorp, rollen: ['teamleider'] });

    expect(antwoord.teams.map((t) => t.id).sort()).toEqual(['T-V1', 'T-V3']);
    expect(audit.map((a) => a.regel).sort((a, b) => a.objectId.localeCompare(b.objectId))).toEqual(
      ['T-V1', 'T-V3'].map((objectId) => ({
        actor: 'TL-1',
        actortype: 'medewerker',
        handeling: 'raadplegen',
        objecttype: 'team',
        objectId,
        doel: 'werk verdelen',
      })),
    );
    expect(audit.map((a) => a.gemeente)).toEqual(['vlietdorp', 'vlietdorp']);
    expect(audit.map((a) => a.regel.objectId)).not.toContain('T-V2');
  });

  // Was V-24 (R-022, R-005).
  it('GC-098: een teamleider ziet alleen teams van de eigen gemeente, ook met hetzelfde interne ID elders', async () => {
    const { mijnTeams, audit, transacties } = opzet({
      heuvelstad: {
        teams: [{ id: 'T-H1', naam: 'Team West' }],
        leden: [
          { team: 'T-H1', medewerker: 'TL-2', rol: 'teamleider' },
          { team: 'T-H1', medewerker: 'C-30', rol: 'consulent' },
        ],
        namen: { 'TL-2': 'Hanna', 'C-30': 'Iris' },
      },
      vlietdorp: {
        teams: [{ id: 'T-V1', naam: 'Team Noord' }],
        leden: [{ team: 'T-V1', medewerker: 'TL-2', rol: 'teamleider' }],
        namen: {},
      },
    });

    // De gemeente komt uit het token: TL-2 logt in bij Heuvelstad.
    const antwoord = await mijnTeams.voor({ id: 'TL-2', gemeente: heuvelstad, rollen: ['teamleider'] });

    expect(antwoord).toEqual({
      teams: [
        {
          id: 'T-H1',
          naam: 'Team West',
          verdeling: 'geen',
          consulenten: [{ id: 'C-30', naam: 'Iris' }],
          andereTeams: [],
        },
      ],
    });
    expect(antwoord.teams.map((t) => t.id)).not.toContain('T-V1');
    expect(transacties).toEqual(['heuvelstad']);
    expect(audit).toEqual([
      {
        gemeente: 'heuvelstad',
        regel: {
          actor: 'TL-2',
          actortype: 'medewerker',
          handeling: 'raadplegen',
          objecttype: 'team',
          objectId: 'T-H1',
          doel: 'werk verdelen',
        },
      },
    ]);
    expect(audit.filter((a) => a.gemeente === 'vlietdorp')).toEqual([]);
  });

  // Was V-25 (R-022, R-005).
  it('GC-099: een consulent kan de teams niet bekijken: 403, geen auditregel', async () => {
    const { mijnTeams, audit, transacties } = opzet({
      vlietdorp: {
        teams: [
          { id: 'T-V1', naam: 'Team Noord' },
          { id: 'T-V2', naam: 'Team Zuid' },
        ],
        leden: [
          { team: 'T-V1', medewerker: 'C-15', rol: 'consulent' },
          { team: 'T-V2', medewerker: 'C-15', rol: 'consulent' },
          { team: 'T-V1', medewerker: 'TL-1', rol: 'teamleider' },
        ],
        namen: { 'C-15': 'Fatima', 'TL-1': 'Tara' },
      },
    });
    const controller = new MijnTeamsController(mijnTeams);

    // De route laat alleen de rol teamleider door (de rollenguard); de use case weigert zelf ook.
    expect(Reflect.getMetadata(ROLLEN, MijnTeamsController.prototype.bekijk)).toEqual(['teamleider']);
    const fout: unknown = await controller.bekijk({ id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] }).then(
      () => undefined,
      (f: unknown) => f,
    );

    expect(fout).toBeInstanceOf(ForbiddenException);
    expect(String((fout as ForbiddenException).getStatus())).toBe('403');
    expect((fout as ForbiddenException).getResponse()).toEqual({ statusCode: 403, message: 'Forbidden' });
    expect(audit.filter((a) => a.gemeente === 'vlietdorp')).toEqual([]);
    expect(transacties).toEqual([]);
  });
});
