import { Kysely, PostgresDialect } from 'kysely';
import { maakPool } from '../gemeente/gemeente-databases.js';
import { GEEN_GEMEENTE } from '../log/log.js';
import { type AdministratieSchema, DATABASE } from './administratie.js';

/** Een pool op de eigen database van het nagebootste systeem. Ze is van geen gemeente. */
export function verbind(
  { host, poort }: { readonly host: string; readonly poort: number },
  gebruiker: string,
  wachtwoord: string,
): Kysely<AdministratieSchema> {
  const pool = maakPool({ host, poort, database: DATABASE, gebruiker, wachtwoord }, GEEN_GEMEENTE);
  return new Kysely<AdministratieSchema>({ dialect: new PostgresDialect({ pool }) });
}
