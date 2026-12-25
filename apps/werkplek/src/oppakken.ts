import { pakOp } from './bff/melding';
import type { Werkvoorraadregel } from './bff/werkvoorraad';

/** Pakt een melding op en geeft de tekst voor de gebruiker (R-004, ADR-0015). */
export async function pakOpMetMelding({
  id,
  zaaknummer,
}: Pick<Werkvoorraadregel, 'id' | 'zaaknummer'>): Promise<string> {
  const status = await pakOp(id).catch(() => 0);
  if (status === 200) return `Melding ${zaaknummer} is opgepakt en staat nu in behandeling.`;
  if (status === 409) return `Melding ${zaaknummer} kan niet meer worden opgepakt.`;
  if (status === 404) return `Melding ${zaaknummer} is niet (meer) aan jou toegewezen.`;
  return `Oppakken van melding ${zaaknummer} is niet gelukt. Probeer het opnieuw.`;
}
