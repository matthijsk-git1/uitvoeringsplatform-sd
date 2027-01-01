import type { Aanvulling } from '../../afwijzen/domain/aanvulling.js';
import type { Uitstelperiode } from '../../afwijzen/domain/uitstel.js';
import type { Signaalgrensrij } from '../../signaalgrens/domain/signaalgrens.js';
import type { AuditRegel } from '../../audit/audittrail.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import type { PersoonInHetKort } from '../../personen/application/personenopslag.js';
import type { EerderToegewezen, VorigeConsulent } from '../domain/herverdelen.js';
import type { Status } from '../domain/status.js';
import type { OpgeslagenTaak, Retourtaak, Taaksoort } from '../domain/taak.js';
import type { LidMetNaam, Lidmaatschap } from '../domain/team.js';
import type { Regelversie } from '../domain/verdeelregel.js';
import type { WaaromBijTeam } from '../domain/wijkteam.js';

// Poorten van de applicatielaag (ADR-0001). De adapters in ../adapters implementeren ze.

export interface MeldingGegevens {
  readonly id: string;
  /** Het nummer waaronder de zaak bekend is (R-051); geeft nooit toegang. */
  readonly zaaknummer: string;
  /** JJJJ-MM-DD */
  readonly meldingsdatum: string;
  /** Intern ID van de consulent (sub uit het token). */
  readonly toegewezenAan: string | null;
  readonly status: Status;
  /** Is de zaak gesloten zonder besluit (R-092 van wmo-aanvraag)? Weggelaten: nee. De opslag vult het altijd. */
  readonly gesloten?: boolean;
  /** Het team waar de melding ligt (ADR-0020). */
  readonly team: string;
  /**
   * ISO-tijdstip van de eerste verstrekking van het verslag (R-013), voor de termijnstatus (R-002, besluit 9). Null
   * of weggelaten: nog niet verstrekt. De opslag vult het altijd.
   */
  readonly eersteVerstrekking?: string | null;
  /**
   * De aanvraagdatum JJJJ-MM-DD (R-025), voor de lopende termijn (R-027). Null of weggelaten: geen aanvraag. De opslag
   * vult het altijd, met één join op de aanvraag (ADR-0037).
   */
  readonly aanvraagdatum?: string | null;
  /** Uitstel waarmee de cliënt instemde (R-089 van wmo-aanvraag), voor de beslistermijn. Weggelaten: geen. De opslag vult het altijd. */
  readonly uitstel?: readonly Uitstelperiode[];
  /** De vraag om aanvulling (R-090 van wmo-aanvraag): zolang de gemeente wacht, staat de beslistermijn stil. Weggelaten: geen. De opslag vult het altijd. */
  readonly aanvulling?: Aanvulling | undefined;
  /**
   * Heeft de melding een open taak? Weggelaten: nee. Een open taak telt ook bij een afgeronde melding (ADR-0038,
   * optie 6A): de teamwerkvoorraad toont haar dan nog. De opslag vult het altijd.
   */
  readonly openTaak?: boolean;
  /** De soort van elke open taak, ook de afgeleide, zoals in Mijn taken. Alleen bij `toegewezenAan`; weggelaten: niet gelezen. */
  readonly openTaken?: readonly Taaksoort[];
  /** Ligt het aangeboden besluit bij de toetser of de besluitvormer (R-029)? Null of weggelaten: nee. De lijsten vullen het altijd. */
  readonly besluitWachtOp?: 'toetser' | 'besluitvormer' | null;
  /** Waarom de melding bij dit team ligt (R-082). Alleen bij `bijTeams`; null of weggelaten: de wijk speelde geen rol. */
  readonly waaromBijTeam?: WaaromBijTeam | null;
}

export interface MeldingenLezer {
  /** Wat de gemeente over haar signaalgrenzen vastlegde (R-077), voor de termijnstatus. */
  signaalgrenzen(gemeente: GemeenteId): Promise<Signaalgrensrij[]>;
  toegewezenAan(gemeente: GemeenteId, consulentId: string): Promise<MeldingGegevens[]>;
  haal(gemeente: GemeenteId, id: string): Promise<MeldingGegevens | undefined>;
  /** De meldingen die bij een van deze teams liggen, in de database van de eigen gemeente. */
  bijTeams(gemeente: GemeenteId, teams: readonly string[]): Promise<MeldingGegevens[]>;
}

/** De inhoud van één melding (GC-052; ADR-0028): alleen te lezen ná de toegangscontrole. */
export interface MeldingInhoud {
  /** Van wie de zaak is (R-052): alleen naam en geboortedatum. */
  readonly cliënt: PersoonInHetKort | null;
  /** R-015 en R-017: geen antwoorden, verzoekteksten of motivering in het zaakverloop. */
  readonly reactietijden: readonly { readonly versie: number; readonly tijdstip: string }[];
  readonly correctietijden: readonly { readonly ingediendOp: string; readonly afgehandeldOp: string | null }[];
  /** Alleen tijdstippen voor het zaakverloop, zonder documentkenmerken of inhoud. */
  readonly documenttijden: readonly { readonly toegevoegdOp: string; readonly vrijgegevenOp: string | null }[];
  /** Synthetische vrije tekst; kan gezondheidsgegevens bevatten (V13). Nooit loggen. */
  readonly hulpvraag: string | null;
  /** ISO-tijdstip van de eerste verstrekte versie van het verslag, of null. */
  readonly eersteVerstrekking: string | null;
  /** ISO-tijdstip van de laatste verstrekte versie van het verslag. Null of weggelaten: geen. De opslag vult het altijd. */
  readonly laatsteVerstrekking?: string | null;
  /** Hoe de zaak zonder besluit eindigde, zolang dat zo is (R-091 en R-092 van wmo-aanvraag). Null of weggelaten: niet. De opslag vult het altijd. */
  readonly einde?: EindeZonderBesluit | null;
  /** Wie de melding had en heeft, op volgorde van toewijzen, zonder de rijen zonder consulent (R-010, AUD-067). */
  readonly toewijzingen: readonly EerderToegewezen[];
  /** De taken bij de melding (TAAKSOORTEN) op volgorde van ontstaan, zonder eigenaar: die wordt afgeleid (ADR-0029). */
  readonly taken: readonly OpgeslagenTaak[];
}

/** De zaak is doorgestuurd (R-091 van wmo-aanvraag) of nu gesloten (R-092). Zonder de ontvanger of de reden. */
export interface EindeZonderBesluit {
  readonly soort: 'doorgestuurd' | 'gesloten';
  /** De dag van doorsturen of van sluiten. */
  readonly op: Kalenderdatum;
}

export const EINDE_VELDEN = ['soort', 'op'] as const satisfies readonly (keyof EindeZonderBesluit)[];

export interface MeldingInhoudLezer {
  inhoud(gemeente: GemeenteId, id: string): Promise<MeldingInhoud>;
}

/** Een open taak bij een melding die aan de consulent is toegewezen (W7, ADR-0029). */
export interface OpenTaak {
  readonly id: string;
  readonly soort: Taaksoort;
  readonly melding: string;
  /** Het zaaknummer van de melding (R-051). */
  readonly zaaknummer: string;
  readonly correctieverzoek: string | null;
  /** Bij een taak `retourbericht` de aanleiding en de retourcodes, anders null of afwezig. */
  readonly retourbericht?: Retourtaak | null;
  /** Bij een taak `overdracht` van wie de melding kwam (R-010, AUD-067), anders null of afwezig. */
  readonly vorigeConsulent?: VorigeConsulent | null;
  /** Wanneer de taak ontstond (ISO). */
  readonly sinds: string;
}

export interface OpenTakenLezer {
  /** De open taken (zonder afhandeling, en van de overdrachten alleen de laatste) van de meldingen die nu aan deze consulent zijn toegewezen. */
  openTakenVan(gemeente: GemeenteId, consulentId: string): Promise<OpenTaak[]>;
}

export interface TeamsLezer {
  /** De lidmaatschappen van een medewerker (intern ID uit het token) in de eigen gemeente. */
  lidmaatschappenVan(gemeente: GemeenteId, medewerker: string): Promise<Lidmaatschap[]>;
}

/** De eigen teams met hun leden (ADR-0034): alles in één transactie in de database van één gemeente. */
export interface MijnTeamsopslag {
  /** De lidmaatschappen van een medewerker (intern ID uit het token). */
  lidmaatschappenVan(medewerker: string): Promise<Lidmaatschap[]>;
  /** ID en naam van deze teams. */
  teams(ids: readonly string[]): Promise<{ readonly id: string; readonly naam: string }[]>;
  /** Alles wat er over de verdeelregel van dit team is vastgelegd (R-076). */
  verdeelregels(team: string): Promise<Regelversie[]>;
  /** Alle teams van de Wmo met een teamleider: daar kan een melding heen (R-010, AUD-017). */
  teamsMetTeamleider(): Promise<{ readonly id: string; readonly naam: string }[]>;
  /** Alle lidmaatschappen in deze teams, met de weergavenaam van het lid (of null als die er niet is). */
  ledenVan(teams: readonly string[]): Promise<LidMetNaam[]>;
  schrijfAudit(regel: AuditRegel): Promise<void>;
}

export interface MijnTeamstransacties {
  binnen<T>(gemeente: GemeenteId, werk: (opslag: MijnTeamsopslag) => Promise<T>): Promise<T>;
}

/** Een statusovergang, alleen geldig als de melding nog deze status en toewijzing heeft. */
export interface StatusWijziging {
  readonly id: string;
  readonly van: Status;
  readonly naar: Status;
  readonly toegewezenAan: string;
}

export interface MeldingenSchrijver {
  /**
   * Wijzigt de status en schrijft de auditregel in één transactie, alleen als de melding nog
   * status `van` heeft en nog aan `toegewezenAan` is toegewezen. Geeft false als dat niet meer
   * zo is (gelijktijdig gewijzigd); dan is er niets geschreven.
   */
  wijzigStatus(gemeente: GemeenteId, wijziging: StatusWijziging, audit: AuditRegel): Promise<boolean>;
}

export interface AuditSchrijver {
  schrijf(gemeente: GemeenteId, regel: AuditRegel): Promise<void>;
}

/** Wie het vraagt: intern ID en gemeente uit het token. */
export interface Consulent {
  readonly id: string;
  readonly gemeente: GemeenteId;
}

/** Wie het vraagt, met de rollen uit het token: voor routes waar de use case de rol controleert (ADR-0020). */
export interface Medewerker extends Consulent {
  readonly rollen: readonly string[];
}

/**
 * Mag deze medewerker deze melding behandelen met dit doel: de rol consulent, een doel dat bij de
 * rol past (R-005, ADR-0024 P6) én de toewijzing (ADR-0015, ADR-0020). Nooit op rol of relatie
 * alleen (security.md).
 */
export function magBehandelen(
  medewerker: Medewerker,
  melding: MeldingGegevens | undefined,
  doel: Doel,
): melding is MeldingGegevens {
  return (
    medewerker.rollen.includes('consulent') &&
    toetsDoel(medewerker.rollen, doel).toegestaan &&
    melding !== undefined &&
    melding.toegewezenAan === medewerker.id
  );
}
