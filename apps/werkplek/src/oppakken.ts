import { pakOp } from './bff/melding';

/** Pakt een melding op en geeft de tekst voor de gebruiker (R-004, ADR-0015). */
export async function pakOpMetMelding(id: string): Promise<string> {
  const status = await pakOp(id).catch(() => 0);
  if (status === 200) return `Melding ${id} is opgepakt en staat nu in behandeling.`;
  if (status === 409) return `Melding ${id} kan niet meer worden opgepakt.`;
  if (status === 404) return `Melding ${id} is niet (meer) aan jou toegewezen.`;
  return `Oppakken van melding ${id} is niet gelukt. Probeer het opnieuw.`;
}
