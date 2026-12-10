import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Kalenderdatum } from '../../wmo-melding/domain/kalenderdatum.js';
import type { Voorziening } from '../domain/aanvraag.js';
import type { Conceptinhoud, Toetsinstelling, Toetsuitkomst } from '../domain/conceptbeschikking.js';
import type { Aanvraagopslag, OpgeslagenAanvraag } from './aanvraagopslag.js';

// Poort voor de conceptbeschikking en de toets (R-028, R-029; ADR-0037, optie 2A): vijf tabellen waar alleen aan
// wordt toegevoegd, en de stand wordt afgeleid. De sleutel van een conceptbeschikking is de aanvraag met het
// volgnummer van de versie. Wie schrijft, neemt eerst de lock op de melding (ADR-0033).

/** De instelling van de gemeente (R-029, R-030); alleen de beheerrol schrijft haar. */
export interface Instelling {
  readonly toets: Toetsinstelling;
  readonly functie: string | null;
  readonly mandaatbesluit: string | null;
}

/** Eén opgeslagen versie van het concept; de laatste telt. */
export interface Conceptversie extends Conceptinhoud {
  readonly volgnummer: number;
  /** Intern ID van de consulent. */
  readonly opgeslagenDoor: string;
  /** ISO-tijdstip. */
  readonly opgeslagenOp: string;
}

export interface Aanbieding {
  readonly volgnummer: number;
  readonly door: string;
  readonly op: string;
}

export interface Toets {
  readonly volgnummer: number;
  readonly uitkomst: Toetsuitkomst;
  /** Alleen bij teruggestuurd. */
  readonly reden: string | null;
  readonly door: string;
  readonly op: string;
}

/** Een aanvraag waarvan de laatste versie van het concept is aangeboden en die nog niet is bekendgemaakt. */
export interface AangebodenAanvraag {
  readonly aanvraag: string;
  readonly melding: string;
  readonly voorziening: string;
  readonly aanvraagdatum: Kalenderdatum;
  /** De uitkomst van de toets op die aanbieding, of null. */
  readonly uitkomst: Toetsuitkomst | null;
}

export interface Beschikkingopslag extends Aanvraagopslag {
  aanvraag(id: string): Promise<OpgeslagenAanvraag | undefined>;
  /** De lijst met voorzieningen van de gemeente (PL3), op naam. */
  voorzieningen(): Promise<Voorziening[]>;
  /** Undefined als de gemeente niet is ingesteld; dan kan er niets worden aangeboden of getoetst. */
  instelling(): Promise<Instelling | undefined>;
  /** Alle versies van het concept bij de aanvraag, de oudste eerst. */
  conceptversies(aanvraag: string): Promise<Conceptversie[]>;
  aanbiedingen(aanvraag: string): Promise<Aanbieding[]>;
  toetsen(aanvraag: string): Promise<Toets[]>;
  isBekendgemaakt(aanvraag: string): Promise<boolean>;
  /** Voor de lijst Besluiten (PL6): in één query, zonder inhoud. */
  aangebodenAanvragen(): Promise<AangebodenAanvraag[]>;
  voegConceptversieToe(melding: string, aanvraag: string, versie: Conceptversie): Promise<void>;
  voegAanbiedingToe(melding: string, aanvraag: string, aanbieding: Aanbieding): Promise<void>;
  voegToetsToe(melding: string, aanvraag: string, toets: Toets): Promise<void>;
}

export interface Beschikkingtransacties {
  binnen<T>(gemeente: GemeenteId, werk: (opslag: Beschikkingopslag) => Promise<T>): Promise<T>;
}
