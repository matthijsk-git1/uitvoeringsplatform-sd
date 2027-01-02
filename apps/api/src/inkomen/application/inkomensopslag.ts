import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { InzendingBestaatAl } from '../../inzending/inzending.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { BsnBestaatAl, type Personenopslag } from '../../personen/application/personenopslag.js';
import type { Koppelgrond } from '../../personen/domain/koppelen.js';
import type { Mediatype } from '../../documentinhoud/domain/inhoud.js';
import type { Auditspoor } from '../../raadplegingen/domain/raadpleging.js';
import type { Aanvulling } from '../domain/aanvulling.js';
import type { GeldendeBekendmaking } from '../domain/bekendmaking.js';
import type { Inkomensdocumentsoort } from '../domain/document.js';
import type { PeriodeVanPersonen } from '../domain/draagkrachtperiode.js';
import type { VastgesteldBesluit } from '../domain/inkomensbesluit.js';
import type { Feitherkomst, Inkomensfeit, VastgelegdFeit } from '../domain/inkomensfeit.js';
import type { Aanvraagweg, Kantoor } from '../domain/papieren-aanvraag.js';
import type { Parameterrij } from '../domain/parameters.js';
import type { Rekeningnummer } from '../domain/rekeningnummer.js';
import type { RedenBuitenDeRoute } from '../domain/route.js';
import type { Inkomensbericht, NieuwInkomensbericht } from './inkomensbericht.js';

// Poort naar de tabellen van Inkomen in de database van één gemeente (R-060; ADR-0047, ADR-0050). Alleen lezen en toevoegen, met de eigen rol
// inkomen_<gemeente>. De personen komen via hun eigen poort, in dezelfde transactie.

/** De partner bij een aanvraag (R-098; ADR-0056), en waarop die koppeling rust. */
export interface NieuwePartner {
  /** Het interne ID. */
  readonly persoon: string;
  readonly grond: Koppelgrond;
  readonly koppelherkomst: string;
}

export interface NieuweInkomensaanvraag {
  readonly id: string;
  readonly team: string;
  /** ISO-tijdstip; bij een aanvraag op papier dat van het invoeren (R-097). */
  readonly ontvangenOp: string;
  readonly datumVanOntvangst: Kalenderdatum;
  /** Het interne ID van de inwoner die aanvraagt, en waarop die koppeling rust. */
  readonly persoon: string;
  readonly grond: Koppelgrond;
  readonly koppelherkomst: string;
  /** Null zonder partner bij de aanvraag. Later komt er geen partner bij. */
  readonly partner: NieuwePartner | null;
  /** Leeg als de inwoner in de route past (R-062). */
  readonly buitenDeRoute: readonly RedenBuitenDeRoute[];
  /** Wanneer de inwoner instemde met berichten via het portaal: bij het aanvragen, of later; anders null (B-007 art. 2:8). */
  readonly instemmingPortaalOp: string | null;
  readonly weg: Aanvraagweg;
  /** Van welk kantoor de brief kwam; null uit het portaal, en als de inwoner zelf schreef. */
  readonly kantoor: Kantoor | null;
  /** Het interne ID van de medewerker die haar op papier aannam; null uit het portaal. */
  readonly ingevoerdDoor: string | null;
  /** De sleutel van de inzending (ADR-0046); zonder sleutel leeg. */
  readonly inzending?: string | undefined;
}

export interface Inkomensaanvraag extends Omit<
  NieuweInkomensaanvraag,
  'inzending' | 'grond' | 'koppelherkomst' | 'ingevoerdDoor' | 'partner'
> {
  /** Het interne ID van de partner bij de aanvraag, of null. */
  readonly partner: string | null;
  /** Van de database, uit dezelfde reeks als de andere domeinen (R-051 van wmo-melding). */
  readonly zaaknummer: string;
}

/** Wie een feit of rekeningnummer vastlegde: het interne ID, en van wie het kwam. */
export interface Vastlegging {
  readonly aanvraag: string;
  readonly herkomst: Feitherkomst;
  readonly door: string;
  /** ISO-tijdstip. */
  readonly op: string;
}

/** Een document bij een aanvraag, met waar de inhoud staat (ADR-0030; ADR-0050, optie 3A). */
export interface Inkomensdocument {
  readonly id: string;
  readonly aanvraag: string;
  readonly soort: Inkomensdocumentsoort;
  readonly mediatype: Mediatype;
  readonly grootte: number;
  readonly sha256: string;
  readonly objectsleutel: string;
  readonly objectversie: string;
  /** Het interne ID van wie het toevoegde, en of dat de inwoner zelf was. */
  readonly door: string;
  readonly herkomst: 'inwoner' | 'medewerker';
  /** ISO-tijdstip. */
  readonly toegevoegdOp: string;
}

/** Voor de beslistermijn: waar de gemeente om vroeg, en wat er binnenkwam (R-061). */
export interface Aanvullingenlezer {
  /** Per aanvraag waarbij om aanvulling is gevraagd. */
  aanvullingen(aanvragen: readonly string[]): Promise<ReadonlyMap<string, Aanvulling>>;
}

/** Een besluit zoals de inwoner het kreeg (R-068). */
export interface BekendgemaaktBesluit extends VastgesteldBesluit, GeldendeBekendmaking {
  /** Het volgnummer in de reeks bij de aanvraag (ADR-0047). */
  readonly volgnummer: number;
}

export interface Inkomensopslag extends Aanvullingenlezer {
  readonly personen: Personenopslag;
  /** Het team waar een aanvraag terechtkomt, of undefined als de gemeente het domein niet gebruikt. */
  inkomensteam(): Promise<string | undefined>;
  /** De rollen van deze medewerker in de teams van Inkomen; leeg als die in geen enkel team zit. */
  rollenBijInkomen(medewerker: string): Promise<readonly string[]>;
  parameters(): Promise<readonly Parameterrij[]>;
  /** Elke draagkrachtperiode waar een van deze mensen bij hoort, met van wie ze is (R-099). */
  draagkrachtperioden(personen: readonly string[]): Promise<readonly PeriodeVanPersonen[]>;
  /** Geeft het zaaknummer dat de database de aanvraag gaf. */
  voegAanvraagToe(aanvraag: NieuweInkomensaanvraag): Promise<string>;
  voegFeitenToe(vastlegging: Vastlegging, feiten: readonly Inkomensfeit[]): Promise<void>;
  voegRekeningnummerToe(vastlegging: Vastlegging, volgnummer: number, nummer: Rekeningnummer): Promise<void>;
  /** De aanvraag die met deze sleutel binnenkwam, van wie dan ook, of undefined (ADR-0046). */
  aanvraagBijInzending(inzending: string): Promise<Inkomensaanvraag | undefined>;
  aanvraag(id: string): Promise<Inkomensaanvraag | undefined>;
  /** De aanvragen van deze persoon, nieuwste eerst. */
  aanvragenVan(persoon: string): Promise<readonly Inkomensaanvraag[]>;
  /** De lock op één aanvraag, dezelfde als die van de medewerkers (LES-0015). */
  vergrendelAanvraag(aanvraag: string): Promise<void>;
  /** De inwoner stemt later alsnog in met berichten via het portaal; hoogstens één keer. */
  voegInstemmingToe(aanvraag: string, tijdstip: string): Promise<void>;
  /** Is er al een besluit vastgesteld, ook als het nog niet is bekendgemaakt? */
  heeftBesluit(aanvraag: string): Promise<boolean>;
  /** Per aanvraag de besluiten die zijn bekendgemaakt, op volgorde. */
  bekendgemaakteBesluiten(aanvragen: readonly string[]): Promise<ReadonlyMap<string, readonly BekendgemaaktBesluit[]>>;
  /** Op volgorde van vastleggen. */
  feiten(aanvraag: string): Promise<readonly VastgelegdFeit[]>;
  /** Op volgorde van vastleggen; het laatste geldt. */
  rekeningnummers(aanvraag: string): Promise<readonly Rekeningnummer[]>;
  voegDocumentToe(document: Inkomensdocument & { readonly inzending?: string | undefined }): Promise<void>;
  /** Op volgorde van toevoegen. */
  documenten(aanvraag: string): Promise<readonly Inkomensdocument[]>;
  /** Het document dat met deze sleutel binnenkwam, van wie dan ook, of undefined (ADR-0046). */
  documentBijInzending(inzending: string): Promise<Inkomensdocument | undefined>;
  voegBerichtToe(bericht: NieuwInkomensbericht): Promise<void>;
  bericht(id: string): Promise<Inkomensbericht | undefined>;
  /** De berichten bij de aanvragen van deze persoon, nieuwste eerst. */
  berichtenVan(persoon: string): Promise<readonly Inkomensbericht[]>;
  /** Elke auditregel van Inkomen over de aanvragen van deze persoon, in willekeurige volgorde (R-072; ADR-0036). */
  sporenVan(persoon: string): Promise<readonly Auditspoor[]>;
  schrijfAudit(regel: AuditRegel): Promise<void>;
}

export interface Inkomenstransacties {
  /**
   * Alles of niets. Faalt met `BsnBestaatAl` als een gelijktijdige transactie dezelfde persoon aanmaakte, en met `InzendingBestaatAl` als die
   * dezelfde sleutel vastlegde.
   */
  binnen<T>(gemeente: GemeenteId, werk: (opslag: Inkomensopslag) => Promise<T>): Promise<T>;
}

/** Voert het werk uit, en nog één keer als een ander tegelijk dezelfde persoon of dezelfde sleutel vastlegde (RG2 van R-006; ADR-0046). */
export async function metNieuwePogingBijBotsing<T>(
  transacties: Inkomenstransacties,
  gemeente: GemeenteId,
  werk: (opslag: Inkomensopslag) => Promise<T>,
): Promise<T> {
  try {
    return await transacties.binnen(gemeente, werk);
  } catch (fout) {
    if (!(fout instanceof BsnBestaatAl || fout instanceof InzendingBestaatAl)) throw fout;
    return transacties.binnen(gemeente, werk);
  }
}
