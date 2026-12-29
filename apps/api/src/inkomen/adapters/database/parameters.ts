import type { Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import type { Parameterinvoer } from '../../domain/parameterinvoer.js';
import { PARAMETERNAMEN, PARAMETERS, type Parameternaam, type Parameterrij } from '../../domain/parameters.js';

// De tabel `parameter` (migratie 0088, ADR-0048): lezen en alleen toevoegen. De verbinding hoort bij één gemeente (ADR-0003). De geschiedenis en
// de auditregel schrijft de database zelf (ADR-0051).

const isNaam = (naam: string): naam is Parameternaam => (PARAMETERNAMEN as readonly string[]).includes(naam);

export async function leesParameters(trx: Transaction<Schema>): Promise<readonly Parameterrij[]> {
  const rijen = await trx.selectFrom('parameter').selectAll().orderBy('id').execute();
  return rijen.map((r) => {
    if (!isNaam(r.naam)) throw new Error(`Onbekende parameter: ${r.naam}`);
    return {
      id: r.id,
      naam: r.naam,
      waarde: r.waarde,
      vervalt: r.vervalt,
      geldtVan: kalenderdatum(r.geldt_van),
      geldtTotEnMet: kalenderdatum(r.geldt_tot_en_met),
      bron: r.bron,
      geregistreerdOp: r.geregistreerd_op,
    };
  });
}

/** `voorstel`: het goedgekeurde voorstel waarmee dit beleid komt (R-080). */
export async function voegParametersToe(
  trx: Transaction<Schema>,
  rijen: readonly (Parameterinvoer & Partial<Pick<Parameterrij, 'vervalt'>>)[],
  voorstel?: string,
): Promise<void> {
  for (const r of rijen) {
    await trx
      .insertInto('parameter')
      .values({
        naam: r.naam,
        niveau: PARAMETERS[r.naam].niveau,
        eenheid: PARAMETERS[r.naam].eenheid,
        waarde: r.waarde,
        geldt_van: r.geldtVan,
        geldt_tot_en_met: r.geldtTotEnMet,
        bron: r.bron,
        ...(r.vervalt !== undefined && { vervalt: r.vervalt }),
        ...(voorstel !== undefined && { voorstel }),
      })
      .execute();
  }
}
