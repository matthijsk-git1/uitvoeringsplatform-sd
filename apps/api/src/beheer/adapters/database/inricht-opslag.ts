import { type Kysely, sql, type Transaction } from 'kysely';
import { PRODUCTKOLOMMEN, productrijUit } from '../../../berichtenverkeer/adapters/database/productrijen.js';
import type { Schema } from '../../../database/schema.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { Kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { perTeam, regelversies } from '../../../wmo-melding/adapters/database/verdeelregel-lezen.js';
import { geldendeVersie, hoogsteVersie } from '../../../wmo-melding/domain/verdeelregel.js';
import { DOMEINEN } from '../../../autorisatie/domain/doelomschrijving.js';
import { ondertekeningsrijen } from '../../../ondertekening/adapters/database/ondertekening-lezen.js';
import { leesControles } from '../../../controle/adapters/database/controle-lezen.js';
import { leesSignaalgrenzen } from '../../../signaalgrens/adapters/database/signaalgrens-lezen.js';
import { leesParameters } from '../../../inkomen/adapters/database/parameters.js';
import type { Inrichtopslag, Inrichttransactie } from '../../application/inrichten.js';
import {
  type GeldendeVerdeelregel,
  KOLOMMEN,
  type Producttabel,
  type Rij,
  type Stand,
  type Tabel,
  TABELLEN,
  type Waarde,
  type Wijziging,
} from '../../domain/inrichtingsbestand.js';

// De inrichting lezen en schrijven als beheerrol (R-050, AUD-050). Zonder actor in de sessie leggen de triggers de wijziging vast op naam van de
// beheerrol, met actortype `beheer` (migraties 0026 en 0065). De namen van tabellen en kolommen komen uit `inrichtingsbestand.ts`, nooit uit het
// bestand; de waarden zijn altijd parameters.

/** Dezelfde transactie, voor een tabel die pas bij het draaien bekend is; het schema kan de kolommen dan niet typen. */
const los = (trx: Transaction<Schema>) => trx as unknown as Kysely<Record<string, Record<string, Waarde>>>;

async function geldendeVerdeelregels(
  trx: Transaction<Schema>,
  vandaag: Kalenderdatum,
): Promise<GeldendeVerdeelregel[]> {
  const wijken = await trx.selectFrom('verdeelregel_wijk').selectAll().execute();
  return [...perTeam(await regelversies(trx))].map(([team, versies]) => {
    const geldend = geldendeVersie(versies, vandaag);
    return {
      team,
      soort: geldend?.soort ?? 'geen',
      hoogsteVersie: hoogsteVersie(versies),
      metIngangsdag: versies.some((v) => v.geldtVan !== null),
      wijken: wijken
        .filter((w) => w.regel === geldend?.id && w.versie === geldend.versie)
        .map(({ wijkcode, consulent }) => ({ wijkcode, consulent })),
    };
  });
}

async function stand(trx: Transaction<Schema>, vandaag: Kalenderdatum): Promise<Stand> {
  const rijen = {} as Record<Exclude<Tabel, Producttabel>, readonly Rij[]>;
  for (const tabel of TABELLEN) {
    if (tabel === 'voorziening_product' || tabel === 'jeugdproduct') continue;
    rijen[tabel] = await los(trx)
      .selectFrom(tabel)
      .select([...KOLOMMEN[tabel]])
      .execute();
  }
  const wmo = await trx.selectFrom('voorziening_product').select(PRODUCTKOLOMMEN).execute();
  const jeugd = await trx.selectFrom('jeugdproduct').select(PRODUCTKOLOMMEN).execute();
  const ondertekeningen = [];
  for (const domein of DOMEINEN) {
    for (const rij of await ondertekeningsrijen(trx, domein)) ondertekeningen.push({ domein, ...rij });
  }
  return {
    rijen,
    producten: [
      ...wmo.map((p) => ({ tabel: 'voorziening_product' as const, object: p.voorziening, ...productrijUit(p) })),
      ...jeugd.map((p) => ({
        tabel: 'jeugdproduct' as const,
        object: `${p.voorziening}/${p.aanbieder}`,
        ...productrijUit(p),
      })),
    ],
    verdeelregels: await geldendeVerdeelregels(trx, vandaag),
    parameters: await leesParameters(trx),
    signaalgrenzen: await leesSignaalgrenzen(trx),
    controles: await leesControles(trx),
    ondertekeningen,
  };
}

async function schrijf(trx: Transaction<Schema>, wijziging: Wijziging): Promise<void> {
  const { soort, tabel, waarden, sleutel } = wijziging;
  if (soort === 'toevoegen') {
    await los(trx).insertInto(tabel).values(waarden).execute();
    return;
  }
  // `gemeente_instelling` heeft één rij en geen sleutel in het bestand.
  let opdracht = los(trx).updateTable(tabel).set(waarden);
  for (const [kolom, waarde] of Object.entries(sleutel)) opdracht = opdracht.where(kolom, '=', waarde);
  const { numUpdatedRows } = await opdracht.executeTakeFirst();
  if (numUpdatedRows !== 1n) throw new Error(`Een wijziging van ${tabel} raakte ${String(numUpdatedRows)} rijen`);
}

export class InrichtOpslag implements Inrichtopslag {
  constructor(private readonly databases: Pick<GemeenteDatabases, 'voor'>) {}

  transactie<T>(gemeente: GemeenteId, alleenLezen: boolean, werk: (t: Inrichttransactie) => Promise<T>): Promise<T> {
    return this.databases
      .voor(gemeente)
      .transaction()
      .execute(async (trx) => {
        if (alleenLezen) await sql`set transaction isolation level repeatable read, read only`.execute(trx);
        // Wie leest gaat door; een beheerder die tegelijk een team wijzigt, wacht tot dit klaar is.
        else {
          const tabellen = [
            ...TABELLEN,
            'verdeelregel',
            'verdeelregel_wijk',
            'parameter',
            'ondertekening',
            'signaalgrens',
            'controle',
          ].map((t) => sql.table(t));
          await sql`lock table ${sql.join(tabellen)} in share row exclusive mode`.execute(trx);
        }
        return werk({
          stand: (vandaag) => stand(trx, vandaag),
          schrijf: async (wijzigingen) => {
            for (const wijziging of wijzigingen) await schrijf(trx, wijziging);
          },
        });
      });
  }
}
