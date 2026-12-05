import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { BsnBestaatAl, type Personenopslag } from '../../personen/application/personenopslag.js';
import type { Koppelgrond } from '../../personen/domain/koppelen.js';
import type { Contactonderwerp, Kanaal } from '../domain/contactmoment.js';
import type { Ontvangstbevestiging } from '../domain/ontvangstbevestiging.js';

// Poort voor koppelen en melden (R-006, R-007): alles in één transactie in de database van één
// gemeente, zodat een melding nooit zonder cliënt of zonder auditregel blijft staan. Alleen
// toevoegen: koppelen werkt bestaande personen niet bij (ADR-0024 P4). De personen zelf gaan via de poort
// van de module personen, in dezelfde transactie (ADR-0025, aanvulling 2026-10-27).

export type Betrokkenheidsrol = 'cliënt' | 'melder namens';

export interface NieuweBetrokkenheid {
  readonly melding: string;
  readonly persoon: string;
  readonly rol: Betrokkenheidsrol;
  readonly koppelgrond: Koppelgrond;
  readonly koppelherkomst: string;
}

export interface NieuweTaak {
  readonly id: string;
  readonly soort: 'mogelijke dubbele persoon';
  readonly melding: string;
  readonly persoon: string;
  readonly kandidaat: string;
}

export interface NieuweMelding {
  readonly id: string;
  /** JJJJ-MM-DD */
  readonly meldingsdatum: string;
  /** Het exacte ontvangsttijdstip, ISO met tijdzone; verandert daarna nooit meer (R-001). */
  readonly ontvangenOp: string;
  readonly team: string;
  /** Null bij een melding uit een contactmoment: dat heeft geen vrije tekst (R-019). */
  readonly hulpvraag: string | null;
}

/**
 * Een bericht in het portaal (R-021): een momentopname, toegankelijk vanaf `toegankelijkOp` (ISO). Hier ontstaat
 * alleen de ontvangstbevestiging; `voorkeur opnieuw instellen` maakt alleen het herstel (KG9). De datums voor de
 * kennisgeving komen uit deze momentopname (ADR-0031, aanvulling 2026-12-05, optie b).
 */
export interface NieuwBericht {
  readonly id: string;
  readonly persoon: string;
  readonly melding: string;
  readonly soort: 'ontvangstbevestiging';
  readonly inhoud: Ontvangstbevestiging;
  readonly toegankelijkOp: string;
}

/** Een contactmoment (R-019), zoals vastgelegd; `melding` als het achteraf een melding bleek (GC-034). */
export interface Contactmoment {
  readonly id: string;
  readonly kanaal: Kanaal;
  readonly onderwerp: Contactonderwerp;
  /** ISO-tijdstip. */
  readonly tijdstip: string;
  /** Null als het contactmoment anoniem is. */
  readonly persoon: string | null;
  readonly vastgelegdDoor: string;
}

export interface Zaakopslag {
  /** De personen, binnen dezelfde transactie. */
  readonly personen: Personenopslag;
  voegBetrokkenheidToe(betrokkenheid: NieuweBetrokkenheid): Promise<void>;
  voegTaakToe(taak: NieuweTaak): Promise<void>;
  voegMeldingToe(melding: NieuweMelding): Promise<void>;
  /** De persoon stemt in met berichten via het portaal (B-007 art. 2:8; ADR-0028). */
  voegInstemmingToe(persoon: string, tijdstip: string): Promise<void>;
  /** Heeft de persoon ooit ingestemd met berichten via het portaal (B-007 art. 2:8)? */
  heeftInstemming(persoon: string): Promise<boolean>;
  /** Een bericht in het portaal, zoals het toegankelijk werd (R-021; ADR-0031). */
  voegBerichtToe(bericht: NieuwBericht): Promise<void>;
  voegContactmomentToe(contactmoment: Contactmoment): Promise<void>;
  /** Het contactmoment met de melding die het achteraf bleek, of undefined. */
  contactmoment(id: string): Promise<(Contactmoment & { readonly melding: string | null }) | undefined>;
  registreerAlsMelding(contactmoment: string, melding: string, door: string, tijdstip: string): Promise<void>;
  schrijfAudit(regel: AuditRegel): Promise<void>;
}

/**
 * Een gelijktijdige transactie registreerde hetzelfde contactmoment als melding (ADR-0033). Er is dan nog geen
 * melding om te vergrendelen; een nieuwe poging ziet de registratie en weigert met een auditregel.
 */
export class ContactmomentTegelijkGeregistreerd extends Error {
  constructor() {
    super('Het contactmoment werd tegelijk als melding geregistreerd');
    this.name = 'ContactmomentTegelijkGeregistreerd';
  }
}

export interface Transacties {
  /**
   * Alles of niets. Faalt met BsnBestaatAl als een gelijktijdige transactie dezelfde persoon aanmaakte, en met
   * ContactmomentTegelijkGeregistreerd als die hetzelfde contactmoment als melding registreerde.
   */
  binnen<T>(gemeente: GemeenteId, werk: (opslag: Zaakopslag) => Promise<T>): Promise<T>;
}

/**
 * Voert het werk uit, en bij een gelijktijdige botsing nog één keer, in een nieuwe transactie. Een gelijktijdig
 * aangemaakte persoon vindt de tweede poging dan (RG2); een gelijktijdig geregistreerd contactmoment ziet ze
 * dan als geregistreerd (ADR-0033).
 */
export async function metNieuwePoging<T>(
  transacties: Transacties,
  gemeente: GemeenteId,
  werk: (opslag: Zaakopslag) => Promise<T>,
): Promise<T> {
  try {
    return await transacties.binnen(gemeente, werk);
  } catch (fout) {
    if (!(fout instanceof BsnBestaatAl || fout instanceof ContactmomentTegelijkGeregistreerd)) throw fout;
    return transacties.binnen(gemeente, werk);
  }
}
