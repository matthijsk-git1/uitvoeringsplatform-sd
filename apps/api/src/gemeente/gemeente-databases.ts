import { Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';
import type { Schema } from '../database/schema.js';
import type { Configuratie } from './configuratie.js';
import type { GemeenteId } from './gemeente.js';

export interface Verbinding {
  readonly host: string;
  readonly poort: number;
  readonly database: string;
  readonly gebruiker: string;
  readonly wachtwoord: string;
}

export type MaakDatabase = (verbinding: Verbinding) => Kysely<Schema>;

// DATE (OID 1082) als tekst JJJJ-MM-DD laten, zodat geen tijdzone een datum verschuift.
pg.types.setTypeParser(pg.types.builtins.DATE, (waarde) => waarde);

/**
 * Een pool voor één gemeentedatabase. Valt een verbinding weg die in de pool op werk wacht, dan geeft de pool een
 * `error`; zonder luisteraar stopt dat het hele proces (LES-0012). De pool gooit die verbinding weg en de
 * volgende query krijgt een nieuwe; hier alleen een regel in de log, met de database en de melding van pg
 * (geen gegevens uit een query).
 */
export function maakPool(verbinding: Verbinding, meld: (tekst: string) => void = console.error): pg.Pool {
  const pool = new pg.Pool({
    host: verbinding.host,
    port: verbinding.poort,
    database: verbinding.database,
    user: verbinding.gebruiker,
    password: verbinding.wachtwoord,
    max: 5,
  });
  pool.on('error', (fout) => meld(`${verbinding.database}: verbinding in de pool verbroken: ${fout.message}`));
  return pool;
}

export const maakPostgresDatabase: MaakDatabase = (verbinding) =>
  new Kysely<Schema>({ dialect: new PostgresDialect({ pool: maakPool(verbinding) }) });

/**
 * De enige weg naar een gemeentedatabase (ADR-0003, ADR-0012). Elke gemeente heeft een eigen
 * verbinding met een eigen rol. Er is geen standaardgemeente en geen methode die alle
 * verbindingen teruggeeft.
 */
export class GemeenteDatabases {
  readonly #databases: ReadonlyMap<GemeenteId, Kysely<Schema>>;

  constructor(configuratie: Configuratie, maak: MaakDatabase = maakPostgresDatabase) {
    this.#databases = new Map(
      configuratie.gemeenten.map((g) => [
        g.gemeente,
        maak({
          host: configuratie.host,
          poort: configuratie.poort,
          database: g.database,
          gebruiker: g.gebruiker,
          wachtwoord: g.wachtwoord,
        }),
      ]),
    );
  }

  voor(gemeente: GemeenteId): Kysely<Schema> {
    const database = this.#databases.get(gemeente);
    if (!database) {
      throw new Error(`Geen database voor gemeente ${gemeente}`);
    }
    return database;
  }

  /** Wordt door NestJS aangeroepen bij het afsluiten; sluit alle pools. */
  async onModuleDestroy(): Promise<void> {
    await Promise.all([...this.#databases.values()].map((database) => database.destroy()));
  }
}
