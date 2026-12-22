import type { Doel } from '../../autorisatie/domain/doel.js';
import { toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import { opNaamDanId } from '../../volgorde.js';
import { consulentenVan, teamsAlsTeamleider } from '../domain/team.js';
import type { Medewerker, MijnTeamstransacties } from './poorten.js';
import { GeenTeamleider } from './teamwerkvoorraad-bekijken.js';

/** Een consulent in een eigen team: het interne ID (voor `naar` en `van`) en de weergavenaam, of null. */
export interface Collega {
  readonly id: string;
  readonly naam: string | null;
}

export interface MijnTeam {
  readonly id: string;
  readonly naam: string;
  readonly consulenten: readonly Collega[];
}

export interface MijnTeams {
  readonly teams: readonly MijnTeam[];
}

/**
 * Vaste velden van het antwoord (ADR-0034, zoals T4). Een test bewaakt dat er geen veld bij komt: geen
 * teamleiders, geen afwezigheid, geen aantallen, en niets anders over een medewerker dan ID en naam.
 */
export const MIJN_TEAMS_VELDEN = {
  antwoord: ['teams'],
  team: ['id', 'naam', 'consulenten'],
  consulent: ['id', 'naam'],
} as const satisfies {
  readonly antwoord: readonly (keyof MijnTeams)[];
  readonly team: readonly (keyof MijnTeam)[];
  readonly consulent: readonly (keyof Collega)[];
};

const DOEL: Doel = 'werk verdelen';

/**
 * De teams waarvan je teamleider bent, met per team de consulenten met hun naam (ADR-0034), voor de keuzelijst
 * bij herverdelen en overdragen (R-010). Vereist de rol teamleider in het token met het doel `werk verdelen`
 * (R-005) én een lidmaatschap als teamleider van het team (R-022). Zonder rol of doel: GeenTeamleider (403,
 * zonder auditregel, T6). Alles in één transactie in de eigen gemeente; per team in het antwoord één auditregel
 * `raadplegen`, want de namen zijn persoonsgegevens van de medewerkers. Geen team: een lege lijst, geen auditregel.
 */
export class MijnTeamsBekijken {
  constructor(private readonly transacties: MijnTeamstransacties) {}

  async voor(teamleider: Medewerker): Promise<MijnTeams> {
    if (!teamleider.rollen.includes('teamleider') || !toetsDoel(teamleider.rollen, DOEL).toegestaan) {
      throw new GeenTeamleider();
    }

    return this.transacties.binnen(teamleider.gemeente, async (opslag): Promise<MijnTeams> => {
      const ids = teamsAlsTeamleider(await opslag.lidmaatschappenVan(teamleider.id));
      if (ids.length === 0) return { teams: [] };

      const leden = await opslag.ledenVan(ids);
      const teams = (await opslag.teams(ids))
        .filter((team) => ids.includes(team.id))
        .sort(opNaamDanId)
        .map((team): MijnTeam => ({
          id: team.id,
          naam: team.naam,
          consulenten: consulentenVan(team.id, leden).map(({ id, naam }): Collega => ({ id, naam })),
        }));

      for (const team of teams) {
        await opslag.schrijfAudit({
          actor: teamleider.id,
          actortype: 'medewerker',
          handeling: 'raadplegen',
          objecttype: 'team',
          objectId: team.id,
          doel: DOEL,
        });
      }
      return { teams };
    });
  }
}
