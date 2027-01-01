import type { Doel } from '../../autorisatie/domain/doel.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { type OpenKennisgeving, zakenZonderEmail } from '../../kennisgeving/domain/kennisgeving.js';
import type { Zaakverwijzing } from '../../zaakverwijzing.js';
import { inTeamwerkvoorraad, isKlaar, toonstatus } from '../domain/status.js';
import { teamsAlsTeamleider } from '../domain/team.js';
import type { AuditSchrijver, MeldingenLezer, MeldingGegevens, Medewerker, TeamsLezer } from './poorten.js';
import type { WachtOp } from '../domain/wacht-op.js';
import type { WaaromBijTeam } from '../domain/wijkteam.js';
import { GEEN_TERMIJN_MEER, regelVoor, sorteer, wachtOpBij, type WerkvoorraadRegel } from './werkvoorraad-regel.js';

/** Een melding zoals de teamleider hem ziet: de regel van de consulent, plus team en toewijzing. */
export interface TeamwerkvoorraadRegel extends WerkvoorraadRegel {
  readonly team: string;
  /** Intern ID van de toegewezen consulent, of null als de melding nog aan niemand is toegewezen. */
  readonly toegewezenAan: string | null;
  /** Wie aan zet is (R-004, AUD-065); zegt niets over de inhoud van de zaak. */
  readonly wachtOp: WachtOp;
  /** Waarom de melding bij dit team ligt (R-082); null als de wijk geen rol speelde. Noemt de wijk zelf niet. */
  readonly waaromBijTeam: WaaromBijTeam | null;
}

/**
 * Vaste velden van een regel in de teamwerkvoorraad (besluiten-teamleider T4). Een test bewaakt
 * dat er geen veld bij komt, zodat er niet ongemerkt persoonsgegevens in de teamlijst komen.
 */
export const TEAMWERKVOORRAAD_VELDEN = [
  'id',
  'zaaknummer',
  'meldingsdatum',
  'status',
  'termijn',
  'einddatum',
  'termijnstatus',
  'resterendeDagen',
  'uitleg',
  'team',
  'toegewezenAan',
  'wachtOp',
  'waaromBijTeam',
] as const satisfies readonly (keyof TeamwerkvoorraadRegel)[];

export interface Teamwerkvoorraad {
  readonly peildatum: Kalenderdatum;
  readonly meldingen: readonly TeamwerkvoorraadRegel[];
  /**
   * Alleen het ID en het zaaknummer van de meldingen van deze teams waarbij de e-mail over een bericht 48 uur na het bericht nog niet weg is
   * (R-021, AUD-045), ook als de melding is afgerond: juist de mail over het besluit telt. Nooit het adres of het bericht.
   */
  readonly emailNietVerstuurd: readonly Zaakverwijzing[];
}

export interface OpenKennisgevingenLezer {
  /** De berichten bij meldingen van deze teams, in elke status, waarvan de kennisgeving nog niet is afgerond. */
  openKennisgevingen(gemeente: GemeenteId, teams: readonly string[]): Promise<OpenKennisgeving[]>;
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
 * [P] Een afgeronde melding met een open taak (ADR-0038, optie 6A): er loopt geen termijn meer, want het besluit is
 * bekendgemaakt (R-030 van wmo-aanvraag). Zo ook een gesloten zaak waarbij daarna nog iets binnenkwam (R-092). De regel noemt daarom geen einddatum en geen termijnstatus, en komt
 * onderaan (R-003: zonder einddatum). De naam van de termijn blijft die van de laatste die liep.
 */
function klaarMetOpenTaak(melding: MeldingGegevens, peildatum: Kalenderdatum): WerkvoorraadRegel {
  return {
    // De signaalgrens doet er niet toe: de termijnstatus valt hieronder weg.
    ...regelVoor(melding, peildatum, []),
    ...GEEN_TERMIJN_MEER,
    uitleg:
      `De ${melding.gesloten === true ? 'zaak is gesloten' : 'melding is afgerond'}: er loopt geen termijn. ` +
      'Ze staat hier omdat er nog een taak open is.',
  };
}

/**
 * De teamwerkvoorraad (ADR-0020, besluiten-teamleider T4 t/m T6): de niet-afgeronde meldingen, en de afgeronde
 * met een open taak (ADR-0038, optie 6A),
 * die liggen bij een team waarvan je teamleider bent, toegewezen of niet, gesorteerd volgens
 * R-003. Vereist de rol teamleider in het token én een lidmaatschap als teamleider van het team.
 * Elke getoonde melding geeft een auditregel; een lege lijst geeft er geen. Daarboven het signaal over e-mail die na 48 uur nog
 * niet weg is (R-021): zolang het speelt, telkens opnieuw uitgerekend.
 */
export class TeamwerkvoorraadBekijken {
  constructor(
    private readonly teams: TeamsLezer,
    private readonly lezer: MeldingenLezer,
    private readonly audit: AuditSchrijver,
    private readonly vandaag: () => Kalenderdatum,
    private readonly kennisgevingen: OpenKennisgevingenLezer,
    /** Het tijdstip van nu, ISO met tijdzone: de 48 uur zijn verstreken uren, geen dagen op een peildatum. */
    private readonly nu: () => string,
  ) {}

  async voor(teamleider: Medewerker, peildatum: Kalenderdatum = this.vandaag()): Promise<Teamwerkvoorraad> {
    // Rol én doel bij de rol (R-005, ADR-0024 P6); zonder een van beide 403 zonder auditregel (T6).
    if (!teamleider.rollen.includes('teamleider') || !toetsDoel(teamleider.rollen, DOEL).toegestaan) {
      throw new GeenTeamleider();
    }

    const teams = teamsAlsTeamleider(await this.teams.lidmaatschappenVan(teamleider.gemeente, teamleider.id));
    if (teams.length === 0) return { peildatum, meldingen: [], emailNietVerstuurd: [] };

    const meldingen = (await this.lezer.bijTeams(teamleider.gemeente, teams)).filter(
      (melding) => teams.includes(melding.team) && inTeamwerkvoorraad(toonstatus(melding), melding.openTaak === true),
    );
    const grenzen = await this.lezer.signaalgrenzen(teamleider.gemeente);
    const regels = sorteer(
      meldingen.map((melding): TeamwerkvoorraadRegel => ({
        ...(isKlaar(toonstatus(melding))
          ? klaarMetOpenTaak(melding, peildatum)
          : regelVoor(melding, peildatum, grenzen)),
        team: melding.team,
        toegewezenAan: melding.toegewezenAan,
        wachtOp: wachtOpBij(melding, this.vandaag()),
        waaromBijTeam: melding.waaromBijTeam ?? null,
      })),
    );

    const emailNietVerstuurd = zakenZonderEmail(
      await this.kennisgevingen.openKennisgevingen(teamleider.gemeente, teams),
      this.nu(),
    );

    // Een auditregel per getoonde melding, één keer, ook als ze in de lijst en in het signaal staat.
    for (const id of new Set([...regels.map((regel) => regel.id), ...emailNietVerstuurd.map((z) => z.id)])) {
      await this.audit.schrijf(teamleider.gemeente, {
        actor: teamleider.id,
        actortype: 'medewerker',
        handeling: 'raadplegen',
        objecttype: 'melding',
        objectId: id,
        doel: DOEL,
      });
    }
    return { peildatum, meldingen: regels, emailNietVerstuurd };
  }
}
