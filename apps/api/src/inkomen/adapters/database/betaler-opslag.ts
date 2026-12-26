import type { Selectable, Transaction } from 'kysely';
import { auditrij } from '../../../audit/audittrail.js';
import { neemSlot } from '../../../berichtenverkeer/adapters/database/slot.js';
import type { BetalingVoorBetalerView, Schema } from '../../../database/schema.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import type { Betaleropslag, Betaaltransactie, OpenBetaling } from '../../application/betaler.js';
import { SYSTEEMSTANDEN } from '../../domain/betaling.js';
import { centen } from '../../domain/centen.js';
import { rekeningnummerUit } from './betaling-opslag.js';
import { zonderDatabasefout } from './inkomens-opslag.js';
import { uitLijst } from './uit-lijst.js';

// Het betaaljournaal voor het betaalproces (migraties 0103 en 0105; R-069, ADR-0049), met de rol betaler_<gemeente>. Ze leest twee views en voegt alleen toe.

const naarBetaling = (rij: Selectable<BetalingVoorBetalerView>): OpenBetaling => ({
  kenmerk: rij.kenmerk,
  pogingen: rij.pogingen,
  antwoorden: rij.antwoorden,
  standen: rij.standen.map((stand) => uitLijst(SYSTEEMSTANDEN, stand)),
  nietBekend: rij.niet_bekend,
  teVergelijken: rij.te_vergelijken,
});

function transactieIn(trx: Transaction<Schema>, gemeente: GemeenteId): Betaaltransactie {
  return {
    betaling: async (kenmerk) => {
      const rij = await trx
        .selectFrom('betaling_voor_betaler')
        .selectAll()
        .where('kenmerk', '=', kenmerk)
        .executeTakeFirst();
      return rij && naarBetaling(rij);
    },
    omAanTeBieden: async (kenmerk) => {
      const rij = await trx
        .selectFrom('betaling_om_aan_te_bieden')
        .select(['rekening', 'rekeningnummer', 'naam', 'bedrag'])
        .where('kenmerk', '=', kenmerk)
        .executeTakeFirst();
      return (
        rij && {
          kenmerk,
          rekening: rij.rekening,
          rekeningnummer: rekeningnummerUit(rij.rekeningnummer),
          naam: rij.naam,
          bedrag: centen(rij.bedrag),
        }
      );
    },
    voegPogingToe: async (poging) => {
      await trx.insertInto('betaalpoging').values(poging).execute();
    },
    voegAntwoordToe: async ({ tijdstip, ...antwoord }) => {
      await trx
        .insertInto('betaalantwoord')
        .values({ ...antwoord, ontvangen_op: tijdstip })
        .execute();
    },
    voegVergelijkingToe: async (vergelijking) => {
      await trx.insertInto('betaalvergelijking').values(vergelijking).execute();
    },
    schrijfAudit: async (regel) => {
      await trx.insertInto('audit').values(auditrij(gemeente, regel)).execute();
    },
  };
}

export class BetalerOpslag implements Betaleropslag {
  readonly #databases: Pick<GemeenteDatabases, 'voor'>;

  constructor(databases: Pick<GemeenteDatabases, 'voor'>) {
    this.#databases = databases;
  }

  async open(gemeente: GemeenteId, uitgevoerdSinds: string): Promise<OpenBetaling[]> {
    const rijen = await this.#databases
      .voor(gemeente)
      .selectFrom('betaling_voor_betaler')
      .selectAll()
      .where((eb) => eb.or([eb('uitgevoerd_op', 'is', null), eb('uitgevoerd_op', '>=', new Date(uitgevoerdSinds))]))
      .orderBy('vrijgegeven_op')
      .orderBy('kenmerk')
      .execute();
    return rijen.map(naarBetaling);
  }

  /**
   * Het slot zit in een eigen transactie, die open blijft zolang het werk duurt. Het heeft een andere naam dan het slot in de triggers van migratie 0102: daar
   * zou het werk hieronder anders op zichzelf wachten.
   */
  async metSlot(gemeente: GemeenteId, kenmerk: string, werk: () => Promise<void>): Promise<void> {
    await this.#databases
      .voor(gemeente)
      .transaction()
      .execute(async (trx) => {
        if (await neemSlot(trx, `betaalronde:${kenmerk}`, false)) await werk();
      });
  }

  binnen<T>(gemeente: GemeenteId, werk: (transactie: Betaaltransactie) => Promise<T>): Promise<T> {
    return zonderDatabasefout(() =>
      this.#databases
        .voor(gemeente)
        .transaction()
        .execute((trx) => werk(transactieIn(trx, gemeente))),
    );
  }
}
