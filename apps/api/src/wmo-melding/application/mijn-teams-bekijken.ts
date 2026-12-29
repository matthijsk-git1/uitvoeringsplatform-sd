import type { Doel } from '../../autorisatie/domain/doel.js';
import { toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { opNaamDanId } from '../../volgorde.js';
import { consulentenVan, teamsAlsTeamleider } from '../domain/team.js';
import { soortOp, type Verdeelsoort } from '../domain/verdeelregel.js';
import type { Medewerker, MijnTeamstransacties } from './poorten.js';
import { GeenTeamleider } from './teamwerkvoorraad-bekijken.js';

/** Een consulent in een eigen team: het interne ID (voor `naar` en `van`) en de weergavenaam, of null. */
export interface Collega {
  readonly id: string;
  readonly naam: string | null;
}

/** Alleen het ID en de naam: niets over wie er in dat team zit. */
export interface AnderTeam {
  readonly id: string;
  readonly naam: string;
}

export interface MijnTeam {
  readonly id: string;
  readonly naam: string;
  /** Hoe het systeem vandaag nieuwe meldingen van dit team verdeelt; de beheerder kiest dat (R-076). */
  readonly verdeling: Verdeelsoort;
  readonly consulenten: readonly Collega[];
  /** De andere teams van de Wmo met een teamleider: daar kan een melding van dit team heen (R-010, AUD-017). */
  readonly andereTeams: readonly AnderTeam[];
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
  team: ['id', 'naam', 'verdeling', 'consulenten', 'andereTeams'],
  consulent: ['id', 'naam'],
  anderTeam: ['id', 'naam'],
} as const satisfies {
  readonly antwoord: readonly (keyof MijnTeams)[];
  readonly team: readonly (keyof MijnTeam)[];
  readonly consulent: readonly (keyof Collega)[];
  readonly anderTeam: readonly (keyof AnderTeam)[];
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
  constructor(
    private readonly transacties: MijnTeamstransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  async voor(teamleider: Medewerker): Promise<MijnTeams> {
    if (!teamleider.rollen.includes('teamleider') || !toetsDoel(teamleider.rollen, DOEL).toegestaan) {
      throw new GeenTeamleider();
    }

    return this.transacties.binnen(teamleider.gemeente, async (opslag): Promise<MijnTeams> => {
      const ids = teamsAlsTeamleider(await opslag.lidmaatschappenVan(teamleider.id));
      if (ids.length === 0) return { teams: [] };

      const leden = await opslag.ledenVan(ids);
      const bestemmingen = (await opslag.teamsMetTeamleider()).sort(opNaamDanId);
      const vandaag = dagInNederland(this.nu());
      const eigen = (await opslag.teams(ids)).filter((team) => ids.includes(team.id)).sort(opNaamDanId);
      const teams: MijnTeam[] = [];
      for (const team of eigen) {
        teams.push({
          id: team.id,
          naam: team.naam,
          verdeling: soortOp(await opslag.verdeelregels(team.id), vandaag),
          consulenten: consulentenVan(team.id, leden).map(({ id, naam }): Collega => ({ id, naam })),
          andereTeams: bestemmingen.filter((b) => b.id !== team.id).map(({ id, naam }) => ({ id, naam })),
        });
      }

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
