import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Eerstekern } from '../domain/inkomensbesluit.js';
import type { Inkomensoordeel } from '../domain/vernietigingslijst.js';

// Wat de vernietigingslijst van een gesloten dossier leest, en het oordeel van de teamleider (R-073; migratie 0113). Alleen lezen en toevoegen.

/** Een dossier dat nu gesloten is, met wat de bewaartermijn bepaalt (R-071). Geen inwoner, bedrag of tekst. */
export interface GeslotenZaak {
  readonly id: string;
  readonly zaaknummer: string;
  /** Het tijdstip van de laatste sluiting, ISO. */
  readonly geslotenOp: string;
  readonly eersteBesluit: Eerstekern['soort'];
  readonly teruggevorderd: boolean;
  /** De laatste dag om bezwaar te maken tegen het laatste besluit. */
  readonly bezwaarTot: Kalenderdatum | null;
}

export interface NieuwInkomensoordeel {
  readonly aanvraag: string;
  readonly oordeel: 'akkoord' | 'uitzondering';
  readonly geslotenOp: string;
  /** De teamleider ging na dat er geen bezwaar of beroep loopt; bij elk akkoord, en nooit bij een uitzondering. */
  readonly geenBezwaar: boolean;
  /** Alleen bij een uitzondering; vrije tekst: nooit loggen. */
  readonly reden: string | null;
  readonly einddatum: Kalenderdatum | null;
  readonly actor: string;
  /** ISO-tijdstip. */
  readonly tijdstip: string;
}

export interface Vernietigingslijstopslag {
  geslotenZakenVan(teams: readonly string[]): Promise<readonly GeslotenZaak[]>;
  /** Undefined als het dossier open is, of niet bestaat. */
  geslotenZaak(aanvraag: string): Promise<GeslotenZaak | undefined>;
  /** Per aanvraag, op volgorde; een aanvraag zonder oordeel ontbreekt. */
  vernietigingsoordelen(aanvragen: readonly string[]): Promise<ReadonlyMap<string, readonly Inkomensoordeel[]>>;
  voegVernietigingsoordeelToe(oordeel: NieuwInkomensoordeel): Promise<void>;
}
