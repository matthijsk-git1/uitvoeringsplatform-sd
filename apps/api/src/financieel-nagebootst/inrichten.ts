import pg from 'pg';
import type { BeheerConfiguratie } from '../gemeente/configuratie.js';
import { DATABASE, richtIn } from './administratie.js';
import type { FinancieelInstellingen } from './instellingen.js';
import { verbind } from './verbinding.js';

/** Maakt de database, de rol en de tabellen, voor zover ze er nog niet zijn. Alleen de eigen rol en de beheerrol komen erbij. Er gaat niets weg. */
export async function maakDatabase(
  database: FinancieelInstellingen['database'],
  beheer: BeheerConfiguratie,
): Promise<void> {
  const client = new pg.Client({
    host: database.host,
    port: database.poort,
    database: 'postgres',
    user: beheer.gebruiker,
    password: beheer.wachtwoord,
  });
  await client.connect();
  try {
    const { rowCount } = await client.query('select 1 from pg_database where datname = $1', [DATABASE]);
    // CREATE DATABASE kent geen parameters. Een vaste naam uit de code, geen invoer.
    if (rowCount === 0) await client.query(`create database ${DATABASE}`);
    await client.query(`revoke all on database ${DATABASE} from public`);
  } finally {
    await client.end();
  }
  const db = verbind(database, beheer.gebruiker, beheer.wachtwoord);
  try {
    await richtIn(db, database.wachtwoord);
  } finally {
    await db.destroy();
  }
}
