import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';

// R-003 Sortering werkvoorraad (docs/context/wmo-melding/regels.md). Eigen productregel [P].
// Einddatum (R-001), oudste eerst; dan meldingsdatum, oudste eerst; dan melding-ID oplopend
// (besluit 2026-10-16), zodat de volgorde altijd vastligt.

export interface TeSorterenMelding {
  readonly id: string;
  readonly meldingsdatum: Kalenderdatum;
  readonly einddatum: Kalenderdatum;
}

// Vergelijkt op tekens (code units), niet op taalinstellingen; JJJJ-MM-DD sorteert zo ook goed.
function vergelijk(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function sorteerWerkvoorraad<T extends TeSorterenMelding>(meldingen: readonly T[]): T[] {
  return [...meldingen].sort(
    (a, b) =>
      vergelijk(a.einddatum, b.einddatum) || vergelijk(a.meldingsdatum, b.meldingsdatum) || vergelijk(a.id, b.id),
  );
}
