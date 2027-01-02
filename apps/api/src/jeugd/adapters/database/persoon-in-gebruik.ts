import { sql, type Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';

// Staat er bij Jeugd nog iets van deze persoon? (R-046 in docs/context/jeugd/regels.md; ADR-0042, optie 4A.) Zonder dit zou
// het vernietigen van de laatste Wmo-zaak een ouder of kind verwijderen dat Jeugd nog kent. Het vernietigen krijgt alleen
// ja of nee (`archief/adapters/database/persoon-in-gebruik.ts`; dreigingsmodel `jeugd.md` JG-I7).

/** Elke kolom van Jeugd die naar een persoon verwijst; een integratietest legt de lijst naast de database. */
export const JEUGD_VERWIJZINGEN_NAAR_PERSOON = [
  'jeugdbetrokkenheid.persoon',
  'jeugdbevoegdheid.ouder',
  'jeugdbevoegdheid.jeugdige',
  'jeugdblokkade.ouder',
  'jeugdblokkade.jeugdige',
  'jeugdbericht.persoon',
  'jeugdinstemming.ouder',
  'jeugdgezagsdrager.ouder',
  'jeugdbesluitconcept.gezagsdrager',
  'jeugdaanbiedertoewijzing.gezagsdrager',
] as const;

export async function jeugdKentPersoon(trx: Transaction<Schema>, persoon: string): Promise<boolean> {
  const { rows } = await sql<{ kent: boolean }>`
    select exists (select 1 from jeugdbetrokkenheid where persoon = ${persoon})
      or exists (select 1 from jeugdbevoegdheid where ouder = ${persoon} or jeugdige = ${persoon})
      or exists (select 1 from jeugdblokkade where ouder = ${persoon} or jeugdige = ${persoon})
      or exists (select 1 from jeugdbericht where persoon = ${persoon})
      or exists (select 1 from jeugdinstemming where ouder = ${persoon})
      or exists (select 1 from jeugdgezagsdrager where ouder = ${persoon})
      or exists (select 1 from jeugdbesluitconcept where gezagsdrager = ${persoon})
      or exists (select 1 from jeugdaanbiedertoewijzing where gezagsdrager = ${persoon}) as kent`.execute(trx);
  // Alleen een uitdrukkelijk nee telt als nee: bij twijfel blijft de persoon.
  return rows[0]?.kent !== false;
}
