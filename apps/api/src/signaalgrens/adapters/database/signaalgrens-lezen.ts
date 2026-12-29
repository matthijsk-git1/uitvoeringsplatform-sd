import type { Kysely } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { parseTermijn, type Signaalgrensrij } from '../../domain/signaalgrens.js';

/** Alles wat de gemeente over haar signaalgrenzen vastlegde (R-077; migratie 0121). Wat er op een dag geldt, zegt `domain/signaalgrens.ts`. */
export async function leesSignaalgrenzen(db: Kysely<Schema>): Promise<Signaalgrensrij[]> {
  const rijen = await db.selectFrom('signaalgrens').select(['id', 'termijn', 'geldt_van', 'dagen']).execute();
  return rijen.map((r) => ({
    volgnummer: Number(r.id),
    termijn: parseTermijn(r.termijn),
    geldtVan: kalenderdatum(r.geldt_van),
    dagen: r.dagen,
  }));
}
