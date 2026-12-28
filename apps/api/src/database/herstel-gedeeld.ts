import { sql, type Transaction } from 'kysely';
import type { Doel } from '../autorisatie/domain/doel.js';

// Gedeeld door herstel.ts, herstel-toegang.ts en herstel-betalingen.ts.

/** Een fout in de invoer of in de stand van de database; de tekst noemt geen gegevens, alleen wat er mis is. */
export class HerstelGeweigerd extends Error {
  override name = 'HerstelGeweigerd';
}

/** Het doel van elke auditregel van het herstel (R-005: beheerrol, ADR-0035 BH7). */
export const DOEL_HERSTEL: Doel = 'gegevens veiligstellen';

// Een ID dat op een intern ID lijkt; 9 cijfers (zoals een BSN) of iets anders tonen we niet.
export const INTERN_ID = /^[A-Za-z0-9._-]+$/;
const NEGEN_CIJFERS = /^[0-9]{9}$/;
/** Mag het herstel dit ID tonen? Alleen een intern ID, nooit iets dat op een BSN lijkt. */
export function magGetoond(id: string): boolean {
  return INTERN_ID.test(id) && !NEGEN_CIJFERS.test(id);
}

/** Het ID zoals het in de uitvoer mag staan. */
export const alsGetoond = (id: string): string => (magGetoond(id) ? id : '(ID niet getoond)');

/** De kolommen van een tabel, op volgorde. */
export async function kolommenVan(trx: Transaction<unknown>, relatie: string): Promise<string[]> {
  const { rows } = await sql<{ attname: string }>`
    select attname from pg_attribute
    where attrelid = ${relatie}::regclass and attnum > 0 and not attisdropped order by attnum`.execute(trx);
  return rows.map((r) => r.attname);
}

/** Een tabel die het herstel overleeft. Vaste namen: ze komen als identifier in de SQL. */
export interface BewaardeTabel {
  readonly tabel: string;
  /** De tijdelijke tabel met de rijen van vóór het herstel. */
  readonly bewaard: string;
  /** De kolommen waaraan een rij te herkennen is. */
  readonly sleutel: readonly string[];
}

/** Zet de rijen van vóór het herstel terug die de back-up niet heeft, met hun eigen volgnummer. Geeft het aantal. */
export async function zetTerug(trx: Transaction<unknown>, { tabel, bewaard, sleutel }: BewaardeTabel): Promise<number> {
  const namen = await kolommenVan(trx, `public.${tabel}`);
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- kolomnamen uit pg_attribute, als identifier gequote
  const kolommen = sql.join(namen.map((k) => sql.id(k)));
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- kolomnamen uit pg_attribute, als identifier gequote
  const bKolommen = sql.join(namen.map((k) => sql.id('b', k)));
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- een vaste tabelnaam (BewaardeTabel), als identifier gequote
  const doel = sql.id('public', tabel);
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- een vaste tabelnaam (BewaardeTabel), als identifier gequote
  const bron = sql.id('pg_temp', bewaard);
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste kolomnamen (BewaardeTabel), als identifier gequote
  const tSleutel = sql.join(sleutel.map((k) => sql.id('t', k)));
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste kolomnamen (BewaardeTabel), als identifier gequote
  const bSleutel = sql.join(sleutel.map((k) => sql.id('b', k)));
  const { rows } = await sql<{ aantal: string }>`
    with terug as (
      insert into ${doel} (${kolommen}) overriding system value
      select ${bKolommen} from ${bron} b
      where not exists (select 1 from ${doel} t where (${tSleutel}) = (${bSleutel}))
      returning 1)
    select count(*) as aantal from terug`.execute(trx);
  return Number(rows[0]?.aantal ?? 0);
}
