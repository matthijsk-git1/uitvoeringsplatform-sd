import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Personenopslag } from '../../personen/application/personenopslag.js';
import type { Gezagsvraagrij } from '../domain/gezagsdragers.js';
import type { GevraagdProduct, RedenZonderZaak } from '../domain/verzoek.js';
import type { Verwijzing } from '../domain/verwijzing.js';
import type { Verwijzingstoets } from '../domain/verwijzingstoets.js';

// Poort naar wat er alleen bij een zaak na een verwijzing is vastgelegd (R-111, R-113, R-114; migratie 0137). Alleen toevoegen.

export interface Verwijzingstoetsrij {
  readonly aanvraag: string;
  /** De versie van de beoordeling waar ze bij hoort: elke toets is er een. */
  readonly versie: number;
  readonly toets: Verwijzingstoets;
}

export interface NieuweGezagsvraag extends Gezagsvraagrij {
  readonly aanvraag: string;
  /** De naam van de bron. */
  readonly bron: string;
}

/** De consulent opende de brief aan deze ouder; het bewijs van het gezag is de vraag van dat moment. */
export interface NieuweBriefopening {
  readonly aanvraag: string;
  readonly vraag: string;
  readonly ouder: string;
  readonly actor: string;
  /** ISO-tijdstip. */
  readonly tijdstip: string;
}

/** Een gevraagd product waar geen zaak van kwam (R-110). */
export interface VerzoekZonderZaak {
  /** Het ID van het ontvangen bericht. */
  readonly bericht: string;
  /** ISO-tijdstip. */
  readonly ontvangenOp: string;
  readonly naamAanbieder: string;
  readonly referentie: string;
  readonly reden: RedenZonderZaak;
}

export interface Verwijzingsopslag {
  /** Om een ouder met gezag te koppelen die de gemeente nog niet kent. */
  readonly personen: Personenopslag;
  /** Wat de aanbieder vroeg; undefined als de zaak niet met een verwijzing begon. */
  verwijzing(aanvraag: string): Promise<Verwijzing | undefined>;
  /** Loopt er in een andere zaak van dit kind in deze periode al een toewijzing van hetzelfde product? */
  looptAl(
    jeugdige: string,
    aanvraag: string,
    gevraagd: Pick<GevraagdProduct, 'categorie' | 'code' | 'ingangsdatum' | 'einddatum'>,
  ): Promise<boolean>;
  laatsteVerwijzingstoets(aanvraag: string): Promise<Verwijzingstoetsrij | undefined>;
  voegVerwijzingstoetsToe(toets: Verwijzingstoetsrij): Promise<void>;
  /** In volgorde van tijd. */
  gezagsvragen(aanvraag: string): Promise<readonly Gezagsvraagrij[]>;
  voegGezagsvraagToe(vraag: NieuweGezagsvraag): Promise<void>;
  /** In volgorde van tijd. */
  briefopeningen(aanvraag: string): Promise<readonly Pick<NieuweBriefopening, 'ouder' | 'tijdstip'>[]>;
  voegBriefopeningToe(opening: NieuweBriefopening): Promise<void>;
  /** De verzoeken zonder zaak die sinds deze dag binnenkwamen, het nieuwste eerst. */
  verzoekenZonderZaak(vanaf: Kalenderdatum): Promise<readonly VerzoekZonderZaak[]>;
}
