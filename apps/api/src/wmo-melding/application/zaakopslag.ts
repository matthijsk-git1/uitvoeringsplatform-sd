import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { BestaandePersoon, Bsn, Koppelgrond } from '../../personen/domain/koppelen.js';
import type { Berichtsoort } from '../domain/bericht.js';
import type { Contactonderwerp, Kanaal } from '../domain/contactmoment.js';

// Poort voor koppelen en melden (R-006, R-007): alles in één transactie in de database van één
// gemeente, zodat een melding nooit zonder cliënt of zonder auditregel blijft staan. Alleen
// toevoegen: koppelen werkt bestaande personen niet bij (ADR-0024 P4).

export type Herkomstsoort = 'digid' | 'brp' | 'invoer';
export type Betrokkenheidsrol = 'cliënt' | 'melder namens';

export interface NieuwePersoon {
  readonly id: string;
  readonly bsn: Bsn | null;
  readonly bsnHerkomst: string | null;
  readonly voornamen: string;
  readonly achternaam: string;
  /** JJJJ-MM-DD */
  readonly geboortedatum: string;
  readonly straat: string | null;
  readonly huisnummer: string;
  readonly postcode: string;
  readonly woonplaats: string | null;
  readonly gegevensHerkomst: string;
}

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

/** Een bericht in het portaal (R-021): een momentopname, toegankelijk vanaf `toegankelijkOp` (ISO). */
export interface NieuwBericht {
  readonly id: string;
  readonly persoon: string;
  readonly melding: string;
  readonly soort: Berichtsoort;
  readonly inhoud: unknown;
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
  personenMetBsn(bsn: Bsn): Promise<BestaandePersoon[]>;
  personenMetAchternaamEnGeboortedatum(achternaam: string, geboortedatum: string): Promise<BestaandePersoon[]>;
  voegHerkomstToe(id: string, soort: Herkomstsoort): Promise<void>;
  voegPersoonToe(persoon: NieuwePersoon): Promise<void>;
  voegBetrokkenheidToe(betrokkenheid: NieuweBetrokkenheid): Promise<void>;
  voegTaakToe(taak: NieuweTaak): Promise<void>;
  voegMeldingToe(melding: NieuweMelding): Promise<void>;
  /** De persoon stemt in met berichten via het portaal (B-007 art. 2:8; ADR-0028). */
  voegInstemmingToe(persoon: string, tijdstip: string): Promise<void>;
  /** Heeft de persoon ooit ingestemd met berichten via het portaal (B-007 art. 2:8)? */
  heeftInstemming(persoon: string): Promise<boolean>;
  /** Een bericht in het portaal, zoals het toegankelijk werd (R-021; ADR-0031). */
  voegBerichtToe(bericht: NieuwBericht): Promise<void>;
  /** Het BSN van een persoon, of null (een persoon zonder BSN). */
  bsnVan(persoon: string): Promise<Bsn | null>;
  voegContactmomentToe(contactmoment: Contactmoment): Promise<void>;
  /** Het contactmoment met de melding die het achteraf bleek, of undefined. */
  contactmoment(id: string): Promise<(Contactmoment & { readonly melding: string | null }) | undefined>;
  registreerAlsMelding(contactmoment: string, melding: string, door: string, tijdstip: string): Promise<void>;
  schrijfAudit(regel: AuditRegel): Promise<void>;
}

/** Een ander maakte tegelijk een persoon met hetzelfde BSN aan (RG2); de transactie is teruggedraaid. */
export class BsnBestaatAl extends Error {
  constructor() {
    super('Er bestaat al een persoon met dit BSN');
    this.name = 'BsnBestaatAl';
  }
}

export interface Transacties {
  /** Alles of niets. Faalt met BsnBestaatAl als een gelijktijdige transactie dezelfde persoon aanmaakte. */
  binnen<T>(gemeente: GemeenteId, werk: (opslag: Zaakopslag) => Promise<T>): Promise<T>;
}

/** Voert het werk uit, en bij een gelijktijdig aangemaakte persoon nog één keer: dan vindt het die persoon (RG2). */
export async function metNieuwePoging<T>(
  transacties: Transacties,
  gemeente: GemeenteId,
  werk: (opslag: Zaakopslag) => Promise<T>,
): Promise<T> {
  try {
    return await transacties.binnen(gemeente, werk);
  } catch (fout) {
    if (!(fout instanceof BsnBestaatAl)) throw fout;
    return transacties.binnen(gemeente, werk);
  }
}
