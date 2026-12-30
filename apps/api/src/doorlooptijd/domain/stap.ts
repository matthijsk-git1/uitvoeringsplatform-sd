import { dagenTussen, type Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';

// Waar een zaak ligt en hoelang (R-083 van wmo-melding, R-084 van jeugd, R-085 van inkomen; ADR-0053). Eigen productregel [P], geen wettelijke eis.
// Elk domein heeft zijn eigen stappen en leidt zelf af in welke een zaak ligt; tellen en samenvatten gaat overal gelijk. Het gaat over de
// stap, nooit over een medewerker.

/** In welke stap een zaak ligt, en op welke dag die begon. */
export interface Begin<S extends string> {
  readonly stap: S;
  readonly sinds: Kalenderdatum;
}

export interface Plek<S extends string> {
  readonly stap: S;
  /** Kalenderdagen sinds het begin van de stap. */
  readonly dagen: number;
}

/** De dag waarop de stap begint, telt als nul. */
export const plekOp = <S extends string>({ stap, sinds }: Begin<S>, peildatum: Kalenderdatum): Plek<S> => ({
  stap,
  dagen: Math.max(0, dagenTussen(sinds, peildatum)),
});

/** De laatste van deze dagen; null telt niet mee. */
export const laatsteDag = (eerste: Kalenderdatum, ...dagen: readonly (Kalenderdatum | null)[]): Kalenderdatum =>
  dagen.reduce<Kalenderdatum>((a, b) => (b !== null && b > a ? b : a), eerste);

export interface Stapsamenvatting<S extends string, W extends string> {
  readonly stap: S;
  readonly wachtOp: W;
  readonly aantal: number;
  /** In dagen; null als er niets ligt. */
  readonly langstWachtend: number | null;
}

/** Elke stap in deze volgorde, ook een lege. */
export const vatPlekkenSamen = <S extends string, W extends string>(
  stappen: readonly S[],
  wachtOp: Readonly<Record<S, W>>,
  plekken: readonly Plek<S>[],
): Stapsamenvatting<S, W>[] =>
  stappen.map((stap) => {
    const dagen = plekken.filter((p) => p.stap === stap).map((p) => p.dagen);
    return {
      stap,
      wachtOp: wachtOp[stap],
      aantal: dagen.length,
      langstWachtend: dagen.length === 0 ? null : dagen.reduce((a, b) => Math.max(a, b)),
    };
  });
