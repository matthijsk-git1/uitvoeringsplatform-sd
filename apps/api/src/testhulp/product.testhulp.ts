import type { Kysely } from 'kysely';
import type { Schema } from '../database/schema.js';

export interface Testproduct {
  readonly aanbieder: string;
  readonly categorie: string;
  readonly code: string;
  readonly laatste_dag: string | null;
}

const KOLOMMEN = ['voorziening', 'aanbieder', 'categorie', 'code', 'laatste_dag'] as const;

/**
 * Wat er voor deze voorziening geldt, en hoe een test dat wijzigt: een nieuwe rij zonder ingangsdag, want een product verandert nooit (migratie 0119).
 * De laatste rij telt, dus een test zet terug wat er stond door dat opnieuw toe te voegen.
 */
export async function wmoproduct(db: Kysely<Schema>, voorziening: string) {
  const eerst = await db
    .selectFrom('voorziening_product')
    .select(KOLOMMEN)
    .where('voorziening', '=', voorziening)
    .where('geldt_van', 'is', null)
    .orderBy('id', 'desc')
    .executeTakeFirstOrThrow();
  return {
    eerst: { aanbieder: eerst.aanbieder, categorie: eerst.categorie, code: eerst.code },
    wijzig: async (anders: Partial<Testproduct> = {}): Promise<void> => {
      await db
        .insertInto('voorziening_product')
        .values({ ...eerst, ...anders })
        .execute();
    },
  };
}

/** Hetzelfde voor alle producten die een aanbieder voor Jeugd levert. */
export async function jeugdproducten(db: Kysely<Schema>, aanbieder: string) {
  const eerst = await db
    .selectFrom('jeugdproduct')
    .distinctOn('voorziening')
    .select(KOLOMMEN)
    .where('aanbieder', '=', aanbieder)
    .where('geldt_van', 'is', null)
    .orderBy('voorziening')
    .orderBy('id', 'desc')
    .execute();
  return {
    wijzig: async (anders: Partial<Pick<Testproduct, 'code' | 'laatste_dag'>> = {}): Promise<void> => {
      await db
        .insertInto('jeugdproduct')
        .values(eerst.map((rij) => ({ ...rij, ...anders })))
        .execute();
    },
  };
}
