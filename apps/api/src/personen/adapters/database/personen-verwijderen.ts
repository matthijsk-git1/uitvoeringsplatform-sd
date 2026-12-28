import { sql, type Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import type { Personenverwijderaar } from '../../application/personenopslag.js';

// Een persoon en zijn herkomst verwijderen bij het vernietigen van zijn laatste zaak (R-036 van de context archief;
// ADR-0041). Alleen binnen de transactie van het beheercommando, als de rol `vernietiger_<gemeente>`: die leest van
// `persoon` alleen het ID en de herkomsten, geen naam, geen BSN en geen adres (migratie 0039). De persoon is altijd
// een parameter, nooit samengevoegde tekst.

export function personenverwijderaarIn(trx: Transaction<Schema>): Personenverwijderaar {
  return {
    verwijder: async (persoon) => {
      const weg = await sql<{ bsn_herkomst: string | null; gegevens_herkomst: string | null }>`
        delete from persoon where id = ${persoon} returning bsn_herkomst, gegevens_herkomst`.execute(trx);
      return weg.rows.flatMap((r) => [r.bsn_herkomst, r.gegevens_herkomst]).filter((h): h is string => h !== null);
    },
    verwijderHerkomstZonderPersoon: async (herkomst) => {
      await sql`
        delete from herkomst h
        where h.id = ${herkomst}
          and not exists (select 1 from persoon p where p.bsn_herkomst = h.id or p.gegevens_herkomst = h.id)`.execute(
        trx,
      );
    },
  };
}
