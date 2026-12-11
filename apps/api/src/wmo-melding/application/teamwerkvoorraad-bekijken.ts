import type { Doel } from '../domain/doel.js';
import type { Kalenderdatum } from '../domain/kalenderdatum.js';
import { toetsDoel } from '../domain/rol-doel.js';
import { inWerkvoorraad } from '../domain/status.js';
import { teamsAlsTeamleider } from '../domain/team.js';
import type { AuditSchrijver, MeldingenLezer, Medewerker, TeamsLezer } from './poorten.js';
import { regelVoor, sorteer, type WerkvoorraadRegel } from './werkvoorraad-regel.js';

/** Een melding zoals de teamleider hem ziet: de regel van de consulent, plus team en toewijzing. */
export interface TeamwerkvoorraadRegel extends WerkvoorraadRegel {
  readonly team: string;
  /** Intern ID van de toegewezen consulent, of null als de melding nog aan niemand is toegewezen. */
  readonly toegewezenAan: string | null;
}

/**
 * Vaste velden van een regel in de teamwerkvoorraad (besluiten-teamleider T4). Een test bewaakt
 * dat er geen veld bij komt, zodat er niet ongemerkt persoonsgegevens in de teamlijst komen.
 */
export const TEAMWERKVOORRAAD_VELDEN = [
  'id',
  'meldingsdatum',
  'status',
  'termijn',
  'einddatum',
  'termijnstatus',
  'resterendeDagen',
  'uitleg',
  'team',
  'toegewezenAan',
] as const satisfies readonly (keyof TeamwerkvoorraadRegel)[];

export interface Teamwerkvoorraad {
  readonly peildatum: Kalenderdatum;
  readonly meldingen: readonly TeamwerkvoorraadRegel[];
}

/** Zonder de rol teamleider in het token (T6); de route weigert dan al met 403. */
export class GeenTeamleider extends Error {
  constructor() {
    super('Geen teamleider');
    this.name = 'GeenTeamleider';
  }
}

const DOEL: Doel = 'termijnen bewaken';

/**
 * De teamwerkvoorraad (ADR-0020, besluiten-teamleider T4 t/m T6): de niet-afgeronde meldingen
 * die liggen bij een team waarvan je teamleider bent, toegewezen of niet, gesorteerd volgens
 * R-003. Vereist de rol teamleider in het token én een lidmaatschap als teamleider van het team.
 * Elke getoonde melding geeft een auditregel; een lege lijst geeft er geen.
 */
export class TeamwerkvoorraadBekijken {
  constructor(
    private readonly teams: TeamsLezer,
    private readonly lezer: MeldingenLezer,
    private readonly audit: AuditSchrijver,
    private readonly vandaag: () => Kalenderdatum,
  ) {}

  async voor(teamleider: Medewerker, peildatum: Kalenderdatum = this.vandaag()): Promise<Teamwerkvoorraad> {
    // Rol én doel bij de rol (R-005, ADR-0024 P6); zonder een van beide 403 zonder auditregel (T6).
    if (!teamleider.rollen.includes('teamleider') || !toetsDoel(teamleider.rollen, DOEL).toegestaan) {
      throw new GeenTeamleider();
    }

    const teams = teamsAlsTeamleider(await this.teams.lidmaatschappenVan(teamleider.gemeente, teamleider.id));
    if (teams.length === 0) return { peildatum, meldingen: [] };

    const meldingen = (await this.lezer.bijTeams(teamleider.gemeente, teams)).filter(
      (melding) => teams.includes(melding.team) && inWerkvoorraad(melding.status),
    );
    const regels = sorteer(
      meldingen.map((melding): TeamwerkvoorraadRegel => ({
        ...regelVoor(melding, peildatum),
        team: melding.team,
        toegewezenAan: melding.toegewezenAan,
      })),
    );

    for (const regel of regels) {
      await this.audit.schrijf(teamleider.gemeente, {
        actor: teamleider.id,
        actortype: 'medewerker',
        handeling: 'raadplegen',
        objecttype: 'melding',
        objectId: regel.id,
        doel: DOEL,
      });
    }
    return { peildatum, meldingen: regels };
  }
}
