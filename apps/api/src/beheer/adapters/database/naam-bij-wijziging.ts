import type { Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';

/**
 * Per ID de naam van wie een wijziging deed (R-023; ADR-0034, aanvulling 2026-12-29). De naam uit de inlog gaat voor; zonder die naam telt de naam die een
 * beheerder bij de medewerkers invulde. Als subquery en niet als view: een view houdt de tabel `medewerker` vast in de weg terug van migratie 0020.
 */
export const namenBijWijziging = <Alias extends string>(trx: Transaction<Schema>, alias: Alias) =>
  trx
    .selectFrom('beheerdernaam as b')
    .fullJoin('medewerker as w', 'w.id', 'b.id')
    .select((eb) => [
      eb.fn.coalesce('b.id', 'w.id').as('id'),
      eb.fn.coalesce('b.weergavenaam', 'w.weergavenaam').as('weergavenaam'),
    ])
    .as(alias);
