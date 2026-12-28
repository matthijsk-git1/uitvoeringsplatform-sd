import type { Selectable } from 'kysely';
import type { ProductTabel } from '../../../database/schema.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { periodenUit, type Productperiode, type Productrij } from '../../domain/aanbod.js';

// De rijen van een producttabel (migratie 0119) naar het domein. Elk domein leest zijn eigen tabel; de vorm is gelijk.

/** De kolommen waar `productrijUit` van uitgaat. */
export const PRODUCTKOLOMMEN = [
  'id',
  'voorziening',
  'aanbieder',
  'categorie',
  'code',
  'geldt_van',
  'laatste_dag',
  'ingetrokken',
] as const;
export type Productkolommen = Pick<Selectable<ProductTabel>, (typeof PRODUCTKOLOMMEN)[number]>;

const datumOfNull = (waarde: string | null) => (waarde === null ? null : kalenderdatum(waarde));

export const productrijUit = (rij: Productkolommen): Productrij => ({
  volgnummer: Number(rij.id),
  aanbieder: rij.aanbieder,
  categorie: rij.categorie,
  code: rij.code,
  geldtVan: datumOfNull(rij.geldt_van),
  laatsteDag: datumOfNull(rij.laatste_dag),
  ingetrokken: rij.ingetrokken,
});

/** De perioden per product; `sleutel` zegt waar een rij bij hoort. */
export function periodenPer(
  rijen: readonly Productkolommen[],
  sleutel: (rij: Productkolommen) => string,
): ReadonlyMap<string, readonly Productperiode[]> {
  const per = new Map<string, Productrij[]>();
  for (const rij of rijen) {
    const bij = per.get(sleutel(rij)) ?? [];
    bij.push(productrijUit(rij));
    per.set(sleutel(rij), bij);
  }
  return new Map([...per].map(([welk, bij]) => [welk, periodenUit(bij)]));
}
