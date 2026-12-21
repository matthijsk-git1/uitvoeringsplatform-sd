import { Kysely, PostgresDialect, sql } from 'kysely';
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
    max: 5,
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

export const maakPostgresDatabase: MaakDatabase = (verbinding, gemeente) =>
  new Kysely<Schema>({ dialect: new PostgresDialect({ pool: maakPool(verbinding, gemeente) }) });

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

  /** Per gemeente de controle die nog loopt (`nietBereikbaar`). */
  readonly #lopend = new Map<GemeenteId, Promise<boolean>>();

  /**
   * Gereedheid (besluit 3 van plan-vervolg-in-sporen.md; ADR-0014, aanvulling 2026-12-05): de gemeenten waarvan de
   * database niet binnen `wachttijdMs` op `select 1` antwoordt. Leest geen gegevens; elke vraag gaat naar de eigen
   * database van die gemeente, met de eigen rol. Geeft de gemeenten terug, nooit een verbinding.
   *
   * Per gemeente loopt hoogstens één controle tegelijk: hangt de database, dan wacht een volgende probe op dezelfde
   * vraag en start hij geen nieuwe. Zo houden probes hoogstens één verbinding uit de pool van vijf vast, en blijft
   * de rest voor de verzoeken.
   */
  async nietBereikbaar(
    wachttijdMs = 2000,
    antwoordt: (database: Kysely<Schema>) => Promise<unknown> = (database) => sql`select 1`.execute(database),
  ): Promise<GemeenteId[]> {
    const uitkomsten = await Promise.all(
      [...this.#databases].map(async ([gemeente, database]) => {
        let op = this.#lopend.get(gemeente);
        if (op === undefined) {
          op = antwoordt(database).then(
            () => true,
            () => false,
          );
          const deze = op;
          this.#lopend.set(gemeente, deze);
          void deze.finally(() => {
            if (this.#lopend.get(gemeente) === deze) this.#lopend.delete(gemeente);
          });
        }
        let wekker: ReturnType<typeof setTimeout> | undefined;
        const telaat = new Promise<false>((klaar) => {
          wekker = setTimeout(() => klaar(false), wachttijdMs);
        });
        try {
          return { gemeente, bereikbaar: await Promise.race([op, telaat]) };
        } finally {
          clearTimeout(wekker);
        }
      }),
    );
    return uitkomsten.filter((u) => !u.bereikbaar).map((u) => u.gemeente);
  }

  /** Wordt door NestJS aangeroepen bij het afsluiten; sluit alle pools. */
  async onModuleDestroy(): Promise<void> {
    await Promise.all([...this.#databases.values()].map((database) => database.destroy()));
  }
}
