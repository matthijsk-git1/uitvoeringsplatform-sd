import { Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';
import type { Schema } from '../database/schema.js';
import { log, type Log, type LogGemeente } from '../log/log.js';
import { type Configuratie, leesLockTimeout, lockTimeoutMsSchema } from './configuratie.js';
import type { GemeenteId } from './gemeente.js';

export interface Verbinding {
  readonly host: string;
  readonly poort: number;
  readonly database: string;
  readonly gebruiker: string;
  readonly wachtwoord: string;
}

export type MaakDatabase = (verbinding: Verbinding, gemeente: GemeenteId) => Kysely<Schema>;

// DATE (OID 1082) als tekst JJJJ-MM-DD laten, zodat geen tijdzone een datum verschuift.
pg.types.setTypeParser(pg.types.builtins.DATE, (waarde) => waarde);

/**
 * Hoe lang een verzoek op een verbinding wacht, ook als alle vijf in gebruik zijn (AUD-007). Langer dan `lock_timeout` (5 seconden),
 * want dan komt een verbinding vanzelf vrij. Samen met de controle van het schema (`Beschikbaarheid`, 2 seconden) korter dan de
 * 10 seconden die de BFF op de API wacht.
 */
const WACHT_OP_VERBINDING_MS = 7000;

/** Hoeveel verbindingen een pool hoogstens opent. `verbindingen.test.ts` toetst dat de som binnen postgres past (AUD-049). */
export const VERBINDINGEN_PER_POOL = 5;

/** Er is geen verbinding met de database van de gemeente te krijgen. De API antwoordt dan 503 (ADR-0014, aanvulling 2026-12-23). */
export class DatabaseOnbereikbaar extends Error {
  constructor(oorzaak: unknown) {
    super('Geen verbinding met de database van de gemeente', { cause: oorzaak });
    this.name = 'DatabaseOnbereikbaar';
  }
}

/**
 * Een pool voor één gemeentedatabase. Valt een verbinding weg die in de pool op werk wacht, dan geeft de pool een
 * `error`; zonder luisteraar stopt dat het hele proces (LES-0012). De pool gooit die verbinding weg en de
 * volgende query krijgt een nieuwe; hier alleen een regel in de log, met de gemeente, de database en de naam en code
 * van de fout (ADR-0003). Niet de melding van pg: die kan een waarde uit een query bevatten.
 *
 * Elke verbinding krijgt `lock_timeout` als startoptie (ADR-0033, aanvulling 2026-11-14): een statement dat
 * langer op een lock wacht, krijgt SQLSTATE `55P03`. Zo houdt een hangende transactie de pool niet vast.
 * Standaard 5000 ms; `DB_LOCK_TIMEOUT_MS` overschrijft dat.
 */
export function maakPool(
  verbinding: Verbinding,
  gemeente: LogGemeente,
  logboek: Log = log,
  lockTimeoutMs: number = leesLockTimeout(process.env),
): pg.Pool {
  if (!lockTimeoutMsSchema.safeParse(lockTimeoutMs).success) {
    throw new Error('Ongeldige lock_timeout: een geheel getal groter dan 0 (ms)');
  }
  const pool = new pg.Pool({
    options: `-c lock_timeout=${lockTimeoutMs}`,
    host: verbinding.host,
    port: verbinding.poort,
    database: verbinding.database,
    user: verbinding.gebruiker,
    password: verbinding.wachtwoord,
    max: VERBINDINGEN_PER_POOL,
    connectionTimeoutMillis: WACHT_OP_VERBINDING_MS,
  });
  pool.on('error', (fout) =>
    logboek.fout(gemeente, `verbinding met ${verbinding.database} in de pool verbroken`, fout),
  );
  // De pool luistert alleen naar een verbinding die vrij is. Valt een verbinding weg terwijl ze in gebruik is (in een
  // transactie, tussen twee queries), dan krijgt de verbinding zelf de fout; zonder luisteraar stopt het hele proces
  // (LES-0012). De query die nog liep, faalt toch; de aanroeper handelt dat af.
  pool.on('connect', (client) =>
    client.on('error', (fout) =>
      logboek.fout(gemeente, `verbinding met ${verbinding.database} verbroken terwijl ze in gebruik was`, fout),
    ),
  );
  return pool;
}

export const maakPostgresDatabase: MaakDatabase = (verbinding, gemeente) => {
  const pool = maakPool(verbinding, gemeente);
  return new Kysely<Schema>({
    dialect: new PostgresDialect({
      pool: {
        connect: async () => {
          try {
            return await pool.connect();
          } catch (fout) {
            throw new DatabaseOnbereikbaar(fout);
          }
        },
        end: () => pool.end(),
        options: pool.options,
      },
    }),
  });
};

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
        maak(
          {
            host: configuratie.host,
            poort: configuratie.poort,
            database: g.database,
            gebruiker: g.gebruiker,
            wachtwoord: g.wachtwoord,
          },
          g.gemeente,
        ),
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

  /** De namen van de gemeenten, op volgorde van de configuratie. Geen verbindingen. */
  get gemeenten(): readonly GemeenteId[] {
    return [...this.#databases.keys()];
  }

  /** Wordt door NestJS aangeroepen bij het afsluiten; sluit alle pools. */
  async onModuleDestroy(): Promise<void> {
    await Promise.all([...this.#databases.values()].map((database) => database.destroy()));
  }
}
