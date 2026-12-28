import type { Kysely } from 'kysely';
import type { Domein } from '../../../autorisatie/domain/doelomschrijving.js';
import type { Schema } from '../../../database/schema.js';
import { type Kalenderdatum, kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { vandaagInNederland } from '../../../klok.js';
import { geldendOp, type Ondertekening, type Ondertekeningsrij } from '../../domain/ondertekening.js';

// De ondertekening van een domein lezen (R-074, ADR-0052; migratie 0117): voor een besluit de geldende van vandaag, voor het beheer alle rijen.

export async function ondertekeningsrijen(db: Kysely<Schema>, domein: Domein): Promise<Ondertekeningsrij[]> {
  const rijen = await db
    .selectFrom('ondertekening')
    .select(['id', 'geldt_van', 'functie', 'mandaatbesluit', 'ingetrokken'])
    .where('domein', '=', domein)
    .execute();
  return rijen.map((r) => ({
    volgnummer: Number(r.id),
    geldtVan: kalenderdatum(r.geldt_van),
    functie: r.functie,
    mandaatbesluit: r.mandaatbesluit,
    ingetrokken: r.ingetrokken,
  }));
}

/** Wie op deze dag ondertekent; zonder dag is dat vandaag. */
export async function leesOndertekening(
  db: Kysely<Schema>,
  domein: Domein,
  dag: Kalenderdatum = vandaagInNederland(),
): Promise<Ondertekening> {
  return geldendOp(await ondertekeningsrijen(db, domein), dag);
}
