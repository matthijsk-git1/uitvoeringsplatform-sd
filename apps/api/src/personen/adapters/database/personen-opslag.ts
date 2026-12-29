import type { Kysely, Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import type { Personenopslag } from '../../application/personenopslag.js';
import type { Adres } from '../../../wijk/domain/wijk.js';
import type { BestaandePersoon, Bsn } from '../../domain/koppelen.js';

// De tabellen `persoon` en `herkomst` (migratie 0005). Alleen deze adapter leest en schrijft ze; een
// lintregel houdt de rest van de API erbuiten (ADR-0025, aanvulling 2026-10-27). De app-rol mag ze
// alleen lezen en toevoegen.

/** Een unieke index op het BSN die afgaat: een ander maakte deze persoon tegelijk aan (RG2). */
export function isDubbelBsn(fout: unknown): boolean {
  return (
    typeof fout === 'object' &&
    fout !== null &&
    (fout as { code?: unknown }).code === '23505' &&
    (fout as { constraint?: unknown }).constraint === 'persoon_bsn_key'
  );
}

const bestaand = (rij: {
  id: string;
  bsn: string | null;
  achternaam: string | null;
  geboortedatum: string | null;
}): BestaandePersoon => ({
  id: rij.id,
  bsn: rij.bsn as Bsn | null,
  achternaam: rij.achternaam,
  geboortedatum: rij.geboortedatum,
});

/** Het adres dat bij de persoon staat, om er de wijk bij te zoeken (R-081); null als de persoon er niet is. De aanroeper schrijft de audit. */
export const adresVan = async (db: Transaction<Schema> | Kysely<Schema>, persoon: string): Promise<Adres | null> =>
  (await db.selectFrom('persoon').select(['postcode', 'huisnummer']).where('id', '=', persoon).executeTakeFirst()) ??
  null;

/** De personen in de database van één gemeente, binnen de transactie (of verbinding) die de aanroeper meegeeft. */
export function personenopslagIn(db: Transaction<Schema> | Kysely<Schema>): Personenopslag {
  const velden = ['id', 'bsn', 'achternaam', 'geboortedatum'] as const;
  return {
    metBsn: async (bsn) =>
      (await db.selectFrom('persoon').select(velden).where('bsn', '=', bsn).execute()).map(bestaand),
    metAchternaamEnGeboortedatum: async (achternaam, geboortedatum) =>
      (
        await db
          .selectFrom('persoon')
          .select(velden)
          .where('achternaam', '=', achternaam)
          .where('geboortedatum', '=', geboortedatum)
          .execute()
      ).map(bestaand),
    voegHerkomstToe: async (id, soort) => {
      await db.insertInto('herkomst').values({ id, soort }).execute();
    },
    voegToe: async (p) => {
      await db
        .insertInto('persoon')
        .values({
          id: p.id,
          bsn: p.bsn,
          bsn_herkomst: p.bsnHerkomst,
          voornamen: p.voornamen,
          achternaam: p.achternaam,
          geboortedatum: p.geboortedatum,
          straat: p.straat,
          huisnummer: p.huisnummer,
          postcode: p.postcode,
          woonplaats: p.woonplaats,
          gegevens_herkomst: p.gegevensHerkomst,
        })
        .execute();
    },
    bsnVan: async (persoon) =>
      ((await db.selectFrom('persoon').select('bsn').where('id', '=', persoon).executeTakeFirst())?.bsn ??
        null) as Bsn | null,
    voornamenVan: async (persoon) =>
      (await db.selectFrom('persoon').select('voornamen').where('id', '=', persoon).executeTakeFirst())?.voornamen ??
      null,
    wieIs: async (persoon) =>
      (await db
        .selectFrom('persoon')
        .select(['voornamen', 'achternaam', 'geboortedatum'])
        .where('id', '=', persoon)
        .executeTakeFirst()) ?? null,
  };
}
