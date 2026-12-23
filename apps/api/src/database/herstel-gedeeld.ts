import type { Doel } from '../autorisatie/domain/doel.js';

// Gedeeld door herstel.ts en herstel-toegang.ts.

/** Een fout in de invoer of in de stand van de database; de tekst noemt geen gegevens, alleen wat er mis is. */
export class HerstelGeweigerd extends Error {
  override name = 'HerstelGeweigerd';
}

/** Het doel van elke auditregel van het herstel (R-005: beheerrol, ADR-0035 BH7). */
export const DOEL_HERSTEL: Doel = 'gegevens veiligstellen';

// Een ID dat op een intern ID lijkt; 9 cijfers (zoals een BSN) of iets anders tonen we niet.
export const INTERN_ID = /^[A-Za-z0-9._-]+$/;
const NEGEN_CIJFERS = /^[0-9]{9}$/;
/** Mag het herstel dit ID tonen? Alleen een intern ID, nooit iets dat op een BSN lijkt. */
export function magGetoond(id: string): boolean {
  return INTERN_ID.test(id) && !NEGEN_CIJFERS.test(id);
}

/** Het ID zoals het in de uitvoer mag staan. */
export const alsGetoond = (id: string): string => (magGetoond(id) ? id : '(ID niet getoond)');
