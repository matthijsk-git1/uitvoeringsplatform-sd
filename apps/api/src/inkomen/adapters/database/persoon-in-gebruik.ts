import { sql, type Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';

// Staat er bij Inkomen nog iets van deze persoon? (R-071 in docs/context/inkomen/regels.md; ADR-0042, optie 4A.) Zonder dit zou het vernietigen
// van de laatste zaak van de Wmo of Jeugd een inwoner verwijderen die Inkomen nog kent. Het vernietigen krijgt alleen ja of nee
// (`archief/adapters/database/persoon-in-gebruik.ts`).

/** Elke kolom van Inkomen die naar een persoon verwijst; een integratietest legt de lijst naast de database. */
export const INKOMEN_VERWIJZINGEN_NAAR_PERSOON = [
  'inkomensaanvraag.persoon',
  'inkomenspartner.persoon',
  'draagkrachtperiode.persoon',
  'draagkrachtperiode.partner',
] as const;

export async function inkomenKentPersoon(trx: Transaction<Schema>, persoon: string): Promise<boolean> {
  const { rows } = await sql<{ kent: boolean }>`
    select exists (select 1 from inkomensaanvraag where persoon = ${persoon})
      or exists (select 1 from inkomenspartner where persoon = ${persoon})
      or exists (select 1 from draagkrachtperiode where persoon = ${persoon} or partner = ${persoon}) as kent`.execute(
    trx,
  );
  // Alleen een uitdrukkelijk nee telt als nee: bij twijfel blijft de persoon.
  return rows[0]?.kent !== false;
}
