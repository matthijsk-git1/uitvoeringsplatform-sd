import type { Kysely, Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import type { TeVergelijken } from '../../domain/vergelijken.js';

/**
 * Wat er van een persoon vergeleken wordt bij een mogelijke dubbel (R-006, AUD-076); undefined als hij er niet is. Alleen als invoer voor
 * `vergelijkPersonen`: naar buiten gaat alleen of iets gelijk is.
 */
export const omTeVergelijken = (
  db: Kysely<Schema> | Transaction<Schema>,
  persoon: string,
): Promise<TeVergelijken | undefined> =>
  db.selectFrom('persoon').select(['voornamen', 'postcode', 'huisnummer']).where('id', '=', persoon).executeTakeFirst();
