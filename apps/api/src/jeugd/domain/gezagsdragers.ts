import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Bronantwoord } from './bevoegdheid.js';

// R-114 Wie het gezag heeft als er geen aanvrager is (docs/context/jeugd/regels.md; ADR-0043, aanvulling 2027-01-02).
// - B-057, BW art. 1:245 [F]: wie het gezag heeft, vertegenwoordigt het kind. B-007, Awb art. 3:41 [F]: bekendmaken aan de belanghebbenden.
// - B-061 OP002x1 [F]: kent de aanbieder de gezagsdrager al, dan hoeft die niet mee in de toewijzing.
// - Een brief aan elke ouder met gezag, en wat er gebeurt als het gezag niet vaststaat: eigen productregel [P].

/** De handelingen waarbij het systeem opvraagt wie het gezag heeft. */
export const GEZAGSHANDELINGEN = ['gezag opvragen', 'vaststellen', 'brief openen'] as const;
export type Gezagshandeling = (typeof GEZAGSHANDELINGEN)[number];

export const GEZAGSVASTSTELLINGEN = ['vastgesteld', 'niet vastgesteld', 'bron niet bereikbaar'] as const;
export type Gezagsvaststelling = (typeof GEZAGSVASTSTELLINGEN)[number];

/** Hoeveel ouders de bron bij dit antwoord noemt. Bij elk ander antwoord staat er geen ouder vast aan wie de gemeente kan schrijven. */
const OUDERS_BIJ: Partial<Record<Bronantwoord, number>> = {
  'eenhoofdig ouderlijk gezag': 1,
  'gezamenlijk ouderlijk gezag': 2,
};

export function stelGezagVast(vraag: {
  readonly antwoord: Bronantwoord;
  readonly inOnderzoek: boolean;
  /** De ouders die de bron noemt en die de gemeente kent. */
  readonly ouders: number;
}): Gezagsvaststelling {
  if (vraag.antwoord === 'bron niet bereikbaar') return 'bron niet bereikbaar';
  return !vraag.inOnderzoek && vraag.ouders === OUDERS_BIJ[vraag.antwoord] ? 'vastgesteld' : 'niet vastgesteld';
}

/** Eén keer dat het systeem de bron vroeg wie het gezag heeft. */
export interface Gezagsvraagrij {
  readonly id: string;
  readonly handeling: Gezagshandeling;
  readonly antwoord: Bronantwoord;
  readonly inOnderzoek: boolean;
  readonly uitkomst: Gezagsvaststelling;
  /** De persoon-ID's van de ouders; alleen gevuld als het gezag is vastgesteld. */
  readonly ouders: readonly string[];
  /** ISO-tijdstip. */
  readonly tijdstip: string;
}

/** Het laatste antwoord; een keer dat de bron zweeg, telt niet. In volgorde van tijd. */
export const laatsteAntwoord = (vragen: readonly Gezagsvraagrij[]): Gezagsvraagrij | undefined =>
  vragen.findLast((v) => v.uitkomst !== 'bron niet bereikbaar');

/** De ouders aan wie de gemeente nu schrijft; leeg zolang het gezag niet vaststaat. */
export const gezagsdragersVan = (vragen: readonly Gezagsvraagrij[]): readonly string[] =>
  laatsteAntwoord(vragen)?.ouders ?? [];

export type RedenGezag = 'gezag niet vastgesteld' | 'gezagsbron niet bereikbaar' | 'blokkade bij een ouder';

/** Waarom het besluit met dit gezag niet verder kan, of null. */
export function gezagHoudtTegen(
  vraag: Pick<Gezagsvraagrij, 'uitkomst'> | undefined,
  /** Geldt er voor een van deze ouders een blokkade (R-039)? */
  geblokkeerd: boolean,
): RedenGezag | null {
  if (vraag?.uitkomst === 'bron niet bereikbaar') return 'gezagsbron niet bereikbaar';
  if (vraag?.uitkomst !== 'vastgesteld') return 'gezag niet vastgesteld';
  return geblokkeerd ? 'blokkade bij een ouder' : null;
}

/** Aan welke ouder de consulent de brief opende, en op welke dag. */
export interface Briefopening {
  readonly ouder: string;
  readonly dag: Kalenderdatum;
}

/**
 * De dag waarop alle brieven klaar waren, of null zolang er een ontbreekt. Eerder kan er niets zijn verstuurd, want er is één dag van versturen voor alle
 * brieven samen.
 */
export function alleBrievenGeopendOp(
  ouders: readonly string[],
  openingen: readonly Briefopening[],
): Kalenderdatum | null {
  let laatste: Kalenderdatum | null = null;
  for (const ouder of ouders) {
    const eerste = openingen
      .filter((o) => o.ouder === ouder)
      .map((o) => o.dag)
      .sort()[0];
    if (eerste === undefined) return null;
    if (laatste === null || eerste > laatste) laatste = eerste;
  }
  return laatste;
}

/** Een ouder met gezag, voor de toewijzing aan de aanbieder. */
export interface Kandidaat {
  readonly ouder: string;
  /** Woont deze ouder volgens de BRP op het adres van het kind? */
  readonly bijHetKind: boolean;
}

/**
 * Wie er als gezagsdrager met de toewijzing meegaat: de ouder bij wie het kind woont. Wonen ze daar allebei, of geen van beiden, dan kiest de consulent.
 * Undefined zolang hij dat niet deed.
 */
export function gezagsdragerVoorBericht(kandidaten: readonly Kandidaat[], gekozen: string | null): string | undefined {
  const bijHetKind = kandidaten.filter((k) => k.bijHetKind);
  const over = bijHetKind.length > 0 ? bijHetKind : kandidaten;
  return over.length === 1 ? over[0]?.ouder : over.find((k) => k.ouder === gekozen)?.ouder;
}
