import { type Kysely, sql } from 'kysely';
import type { GemeenteVerbinding } from '../gemeente/configuratie.js';
import type { Schema } from './schema.js';

// Voegt een databaserol toe aan een database die al gegevens heeft (ADR-0050, optie 4A). Het init-script van postgres doet dat alleen bij een leeg
// volume. Wat er al is, blijft zoals het is, ook een wachtwoord. Er gaat nooit een rol weg. De rechten op tabellen geeft de migratie van de rol.

export type Rolstand = 'was er al' | 'mist het recht om te verbinden' | 'ontbreekt';

export interface Roluitkomst {
  readonly rol: string;
  /** De stand vóór het commando. */
  readonly stand: Rolstand;
}

/** Eén gemeente, in één transactie: alle ontbrekende rollen, of geen. Zonder `voerUit` alleen lezen. */
export async function voegRollenToe(
  db: Kysely<Schema>,
  rollen: readonly GemeenteVerbinding[],
  voerUit: boolean,
): Promise<readonly Roluitkomst[]> {
  return db
    .transaction()
    .setAccessMode(voerUit ? 'read write' : 'read only')
    .execute(async (trx) => {
      const uitkomsten: Roluitkomst[] = [];
      for (const { gebruiker, wachtwoord } of rollen) {
        const stand = await leesStand(trx, gebruiker);
        uitkomsten.push({ rol: gebruiker, stand });
        if (!voerUit || stand === 'was er al') continue;
        // CREATE ROLE kent geen parameters. Naam en wachtwoord gaan als instelling van deze transactie mee, zodat ze nooit in de tekst van een
        // statement staan, en dus ook niet in de log van postgres.
        await sql`select set_config('rollen.naam', ${gebruiker}, true), set_config('rollen.wachtwoord', ${wachtwoord}, true)`.execute(
          trx,
        );
        if (stand === 'ontbreekt') {
          await sql`do $$ begin
            execute format('create role %I login password %L', current_setting('rollen.naam'), current_setting('rollen.wachtwoord'));
          end $$`.execute(trx);
        }
        await sql`do $$ begin
          execute format('grant connect on database %I to %I', current_database(), current_setting('rollen.naam'));
        end $$`.execute(trx);
      }
      return uitkomsten;
    });
}

async function leesStand(trx: Kysely<Schema>, rol: string): Promise<Rolstand> {
  const { rows } = await sql<{ verbindt: boolean }>`
    select has_database_privilege(oid, current_database(), 'CONNECT') as verbindt from pg_roles where rolname = ${rol}`.execute(
    trx,
  );
  if (rows[0] === undefined) return 'ontbreekt';
  return rows[0].verbindt ? 'was er al' : 'mist het recht om te verbinden';
}
