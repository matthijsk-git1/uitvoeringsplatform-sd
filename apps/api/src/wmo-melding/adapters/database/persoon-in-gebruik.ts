import { sql, type Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';

// Staat er bij de Wmo nog iets van deze persoon? (R-036, P9; ADR-0042, optie 4A.) Het vernietigen vraagt dit aan elk
// domein voordat het een persoon verwijdert (`archief/adapters/database/persoon-in-gebruik.ts`).

/**
 * Elke kolom van de Wmo die naar een persoon verwijst en hem laat blijven: een melding, een contactmoment, en een taak,
 * verslag, reactie, correctieverzoek of bericht bij een andere zaak. Een bericht zonder zaak (na een herstel, KG9) houdt hem
 * niet vast en gaat met hem mee (R-036, AUD-039). Een integratietest legt deze lijst naast de
 * verwijzende sleutels in de database (`archief/vernietigen.integratie.test.ts`).
 */
export const WMO_VERWIJZINGEN_NAAR_PERSOON = [
  'betrokkenheid.persoon',
  'contactmoment.persoon',
  'taak.persoon',
  'taak.kandidaat',
  'verslagversie.verstrekt_aan',
  'reactie.persoon',
  'correctieverzoek.persoon',
  'bericht.persoon',
] as const;

export async function wmoKentPersoon(trx: Transaction<Schema>, persoon: string): Promise<boolean> {
  const { rows } = await sql<{ kent: boolean }>`
    select exists (select 1 from betrokkenheid where persoon = ${persoon})
      or exists (select 1 from contactmoment where persoon = ${persoon})
      or exists (select 1 from taak where persoon = ${persoon} or kandidaat = ${persoon})
      or exists (select 1 from verslagversie where verstrekt_aan = ${persoon})
      or exists (select 1 from reactie where persoon = ${persoon})
      or exists (select 1 from correctieverzoek where persoon = ${persoon})
      or exists (select 1 from bericht where persoon = ${persoon} and melding is not null) as kent`.execute(trx);
  // Alleen een uitdrukkelijk nee telt als nee: bij twijfel blijft de persoon.
  return rows[0]?.kent !== false;
}
