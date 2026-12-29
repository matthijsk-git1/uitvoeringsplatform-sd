import type { Kysely } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { vandaagInNederland } from '../../../klok.js';
import { type Controle, type Controlerij, parseControle, staatAan } from '../../domain/controle.js';

/** Alles wat er over de controles van de gemeente is vastgelegd (R-078; migratie 0122). Wat er op een dag geldt, zegt `domain/controle.ts`. */
export async function leesControles(db: Kysely<Schema>): Promise<Controlerij[]> {
  const rijen = await db.selectFrom('controle').select(['id', 'controle', 'geldt_van', 'aan']).execute();
  return rijen.map((r) => ({
    volgnummer: Number(r.id),
    controle: parseControle(r.controle),
    geldtVan: kalenderdatum(r.geldt_van),
    aan: r.aan,
  }));
}

/** Welke controles er vandaag aan staan. */
export async function controlesVandaag(db: Kysely<Schema>): Promise<(controle: Controle) => boolean> {
  const rijen = await leesControles(db);
  const vandaag = vandaagInNederland();
  return (controle) => staatAan(rijen, controle, vandaag);
}
