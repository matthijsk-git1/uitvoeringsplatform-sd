import { GEEN_GEMEENTE, logregel } from '../log/log.js';

// De regel die de kennisgever in de log zet als het proces stopt (ADR-0031, dreigingsmodel KG3). Alleen de soort
// van de fout en de plek, nooit de melding: die kan een e-mailadres bevatten, bijvoorbeeld van de mailserver. De
// regel bij een mislukte ronde gaat gewoon via de logfunctie (`log/log.ts`).

/** De plek uit de stack, zonder de melding: alleen regels die met `at` beginnen, hoogstens acht. */
function plekVan(fout: unknown): string[] {
  if (!(fout instanceof Error) || fout.stack === undefined) return [];
  // De stack begint met de melding, en die kan over meer regels gaan. Haal hem er eerst uit.
  const stack = fout.message === '' ? fout.stack : fout.stack.split(fout.message).join('');
  return stack
    .split('\n')
    .filter((regel) => regel.trimStart().startsWith('at '))
    .slice(0, 8);
}

/** De regels als het proces stopt na een fout buiten een ronde. Het proces hoort niet bij één gemeente: `-`. */
export function stopregel(soort: string, fout: unknown, proces = 'kennisgever'): string {
  return [logregel(GEEN_GEMEENTE, `${proces}: gestopt na ${soort}`, fout), ...plekVan(fout)].join('\n');
}
