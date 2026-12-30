import type { Kysely } from 'kysely';
import {
  periodenPer,
  type Productkolommen,
  PRODUCTKOLOMMEN,
} from '../../../berichtenverkeer/adapters/database/productrijen.js';
import { type Productperiode, vroegsteLaatsteDag } from '../../../berichtenverkeer/domain/aanbod.js';
import type { Schema } from '../../../database/schema.js';
import { kalenderdatum, type Kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';

// De producten van de voorzieningen van de Wmo (R-031; R-075 van wmo-melding; migratie 0119), voor de lezers in dit domein. Wat er op een dag geldt,
// rekent het domein uit, niet de database.

const voorziening = (rij: Productkolommen) => rij.voorziening;

/** Per voorziening wat er wanneer geldt; met `welke` alleen die. */
export async function leesProductperioden(
  db: Kysely<Schema>,
  welke?: string,
): Promise<ReadonlyMap<string, readonly Productperiode[]>> {
  const rijen = await db
    .selectFrom('voorziening_product')
    .select(PRODUCTKOLOMMEN)
    .$if(welke !== undefined, (qb) => qb.where('voorziening', '=', welke ?? ''))
    .execute();
  return periodenPer(rijen, voorziening);
}

/** De laatste dag per aanbieder; wie er geen heeft, staat er niet in. */
export async function laatsteDagVanAanbieders(db: Kysely<Schema>): Promise<ReadonlyMap<string, Kalenderdatum>> {
  const rijen = await db.selectFrom('aanbieder').select(['id', 'laatste_dag']).execute();
  return new Map(rijen.flatMap((r) => (r.laatste_dag === null ? [] : [[r.id, kalenderdatum(r.laatste_dag)] as const])));
}

/** Een periode zoals een query haar meekrijgt, met de vroegste laatste dag van product en aanbieder. */
export interface ProductInPeriode {
  readonly voorziening: string;
  readonly aanbieder: string;
  readonly categorie: string;
  readonly code: string;
  readonly van: string | null;
  readonly tot_en_met: string | null;
  readonly laatste_dag: string | null;
}

export async function productenInPerioden(db: Kysely<Schema>): Promise<ProductInPeriode[]> {
  const perioden = await leesProductperioden(db);
  const stoptOp = await laatsteDagVanAanbieders(db);
  return [...perioden].flatMap(([voorziening, bij]) =>
    bij.map(({ aanbieder, categorie, code, van, totEnMet, laatsteDag }) => ({
      voorziening,
      aanbieder,
      categorie,
      code,
      van,
      tot_en_met: totEnMet,
      laatste_dag: vroegsteLaatsteDag(laatsteDag, stoptOp.get(aanbieder) ?? null),
    })),
  );
}
