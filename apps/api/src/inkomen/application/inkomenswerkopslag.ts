import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Herverdeelreden } from '../../herverdeling/domain/reden.js';
import type { OpenKennisgeving } from '../../kennisgeving/domain/kennisgeving.js';
import type { PersoonInHetKort } from '../../personen/application/personenopslag.js';
import type { Inkomensfeit } from '../domain/inkomensfeit.js';
import type { HuidigeToewijzing } from '../domain/toewijzen.js';
import type { Inkomensaanvraag, Inkomensdocument } from './inkomensopslag.js';

// Poort naar de tabellen van Inkomen voor de medewerkers (R-072; ADR-0050). Los van die van de inwoner: wat de portaalroutes gebruiken, kan geen
// werkvoorraad lezen. Alleen lezen en toevoegen.

/** Een aanvraag met wie haar nu heeft; null als ze nog niet is toegewezen. */
export interface AanvraagMetToewijzing extends Inkomensaanvraag {
  readonly toewijzing: HuidigeToewijzing | null;
}

export interface NieuweToewijzing {
  readonly aanvraag: string;
  readonly nummer: number;
  readonly consulent: string;
  /** Null als er niemand was van wie de aanvraag wegging. */
  readonly reden: Herverdeelreden | null;
  readonly toelichting: string | null;
  readonly actor: string;
  /** ISO-tijdstip. */
  readonly tijdstip: string;
}

export interface TeamVanInkomen {
  readonly id: string;
  readonly naam: string;
}

export interface ConsulentVanEenTeam {
  readonly team: string;
  readonly id: string;
  /** De weergavenaam, of null als de medewerker er geen heeft (ADR-0034). */
  readonly naam: string | null;
}

export interface Inkomenswerkopslag {
  /**
   * De lock op het team, dezelfde als die van het beheer: een lidmaatschap eindigt niet terwijl iemand toewijst (ADR-0033; R-023, BH8). Altijd
   * vóór de lock op een aanvraag.
   */
  vergrendelTeam(team: string): Promise<void>;
  /** De lock op één aanvraag, vóór elke handeling die iets toevoegt (LES-0015). */
  vergrendelAanvraag(aanvraag: string): Promise<void>;
  aanvraag(id: string): Promise<AanvraagMetToewijzing | undefined>;
  /** De aanvragen die nu aan deze consulent zijn toegewezen. */
  aanvragenBij(consulent: string): Promise<readonly AanvraagMetToewijzing[]>;
  aanvragenInTeams(teams: readonly string[]): Promise<readonly AanvraagMetToewijzing[]>;
  /** De teams van Inkomen waarvan deze medewerker inkomensteamleider is. */
  teamsGeleidDoor(medewerker: string): Promise<readonly TeamVanInkomen[]>;
  /** De inkomensconsulenten van deze teams. */
  consulentenVan(teams: readonly string[]): Promise<readonly ConsulentVanEenTeam[]>;
  /** De berichten bij aanvragen van deze teams waarvan de kennisgeving nog niet is afgerond. */
  openKennisgevingen(teams: readonly string[]): Promise<readonly OpenKennisgeving[]>;
  voegToewijzingToe(toewijzing: NieuweToewijzing): Promise<void>;
  voegOppakkingToe(aanvraag: string, nummer: number, tijdstip: string): Promise<void>;
  wieIs(persoon: string): Promise<PersoonInHetKort | null>;
  /** Op volgorde van vastleggen. */
  feiten(aanvraag: string): Promise<readonly Inkomensfeit[]>;
  /** Op volgorde van toevoegen. */
  documenten(aanvraag: string): Promise<readonly Inkomensdocument[]>;
  schrijfAudit(regel: AuditRegel): Promise<void>;
}

export interface Inkomenswerktransacties {
  /** Alles of niets. Een lock die te lang wacht, wordt `MeldingBezet` (ADR-0033). */
  binnen<T>(gemeente: GemeenteId, werk: (opslag: Inkomenswerkopslag) => Promise<T>): Promise<T>;
}
