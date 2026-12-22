import { sql, type Transaction } from 'kysely';
import { auditrij } from '../../../audit/audittrail.js';
import type { Schema } from '../../../database/schema.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import type { Kennisgevingopslag, Kennisgevingtransacties, OpenBericht } from '../../application/kennisgever.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { type BerichtVoorDeMail, opnieuwAlsMisluktVoor, UITKOMSTEN } from '../../domain/kennisgeving.js';
import { moetOpnieuwInstellen } from './opnieuw-instellen.js';

// De wachtrij en de pogingen van de kennisgever (R-021; ADR-0031, aanvulling B3b). Draait als de rol
// kennisgever_<gemeente>: van het bericht alleen ID, persoon, tijdstip, soort, de twee datums (migratie 0024;
// ADR-0031, aanvulling 2026-12-05, optie b) en het versienummer van een verslag (migratie 0025; aanvulling 2026-12-06), de voorkeur lezen, een poging en een auditregel toevoegen.
// Twee kennisgevers tegelijk: elk bericht pas na pg_try_advisory_xact_lock; wie het slot niet krijgt, slaat
// het bericht over.

/** [P] Hoogstens zoveel berichten per gemeente per ronde; de rest volgt in de volgende ronde. */
export const PER_RONDE = 100;

const tijd = (waarde: Date | string): string => new Date(waarde).toISOString();

/**
 * De soort met de datums of de versie; de checks `bericht_datums_bij_soort` (migratie 0024),
 * `bericht_verslag_bij_soort` (migratie 0025) en `bericht_beslissing_bij_soort` (migratie 0030) houden ze bij elkaar.
 */
function voorDeMail(rij: {
  soort: string;
  onderzoek_tot: string | null;
  plan_tot: string | null;
  versie: number | null;
  beslissing_tot: string | null;
  bezwaar_tot: string | null;
}): BerichtVoorDeMail {
  if (rij.soort === 'ontvangstbevestiging' && rij.onderzoek_tot !== null && rij.plan_tot !== null) {
    return {
      soort: 'ontvangstbevestiging',
      onderzoekTot: kalenderdatum(rij.onderzoek_tot),
      planTot: kalenderdatum(rij.plan_tot),
    };
  }
  if (rij.soort === 'voorkeur opnieuw instellen') return { soort: 'voorkeur opnieuw instellen' };
  if (rij.soort === 'verslag' && rij.versie !== null) return { soort: 'verslag', versie: rij.versie };
  if (rij.soort === 'ontvangstbevestiging aanvraag' && rij.beslissing_tot !== null) {
    return { soort: 'ontvangstbevestiging aanvraag', beslissingTot: kalenderdatum(rij.beslissing_tot) };
  }
  if (rij.soort === 'beschikking' && rij.bezwaar_tot !== null) {
    return { soort: 'beschikking', bezwaarTot: kalenderdatum(rij.bezwaar_tot) };
  }
  throw new Error('Onbekende soort of ontbrekende datums of versie van een bericht in de database');
}

function opslagIn(trx: Transaction<Schema>, gemeente: GemeenteId): Kennisgevingopslag {
  return {
    pogingen: async (bericht) =>
      (
        await trx
          .selectFrom('kennisgevingverzending')
          .select(['uitkomst', 'tijdstip'])
          .where('bericht', '=', bericht)
          .orderBy('tijdstip')
          .execute()
      ).map((r) => {
        const uitkomst = UITKOMSTEN.find((u) => u === r.uitkomst);
        if (uitkomst === undefined) throw new Error('Onbekende uitkomst van een kennisgeving in de database');
        return { uitkomst, tijdstip: tijd(r.tijdstip) };
      }),
    voorkeur: async (persoon) => {
      const rij = await trx
        .selectFrom('kennisgevingvoorkeur')
        .select(['id', 'adres', 'wil_kennisgeving'])
        .where('persoon', '=', persoon)
        .orderBy('tijdstip', 'desc')
        .orderBy('id', 'desc')
        .executeTakeFirst();
      return rij && { id: rij.id, adres: rij.adres, wilKennisgeving: rij.wil_kennisgeving };
    },
    moetOpnieuwInstellen: async (persoon) => moetOpnieuwInstellen(trx, persoon),
    voegPogingToe: async (poging) => {
      await trx.insertInto('kennisgevingverzending').values(poging).execute();
    },
    schrijfAudit: async (regel) => {
      await trx.insertInto('audit').values(auditrij(gemeente, regel)).execute();
    },
  };
}

export class KennisgevingOpslag implements Kennisgevingtransacties {
  readonly #databases: GemeenteDatabases;

  constructor(databases: GemeenteDatabases) {
    this.#databases = databases;
  }

  async openBerichten(gemeente: GemeenteId, nu: string): Promise<OpenBericht[]> {
    const rijen = await this.#databases
      .voor(gemeente)
      .selectFrom('bericht as b')
      .select([
        'b.id',
        'b.persoon',
        'b.toegankelijk_op',
        'b.soort',
        'b.onderzoek_tot',
        'b.plan_tot',
        'b.versie',
        'b.beslissing_tot',
        'b.bezwaar_tot',
      ])
      .where('b.toegankelijk_op', '<=', new Date(nu))
      .where(({ exists, not, selectFrom }) =>
        not(
          exists(
            selectFrom('kennisgevingverzending as v')
              .select(sql`1`.as('een'))
              .whereRef('v.bericht', '=', 'b.id')
              .where((v) =>
                v.or([v('v.uitkomst', '<>', 'mislukt'), v('v.tijdstip', '>', new Date(opnieuwAlsMisluktVoor(nu)))]),
              ),
          ),
        ),
      )
      .orderBy('b.toegankelijk_op')
      .orderBy('b.id')
      .limit(PER_RONDE)
      .execute();
    return rijen.map((r) => ({
      id: r.id,
      persoon: r.persoon,
      toegankelijkOp: tijd(r.toegankelijk_op),
      voorDeMail: voorDeMail(r),
    }));
  }

  async metSlot<T>(
    gemeente: GemeenteId,
    bericht: string,
    werk: (opslag: Kennisgevingopslag) => Promise<T>,
  ): Promise<T | undefined> {
    return this.#databases
      .voor(gemeente)
      .transaction()
      .execute(async (trx) => {
        const { rows } = await sql<{ slot: boolean }>`
          select pg_try_advisory_xact_lock(hashtextextended(${`kennisgeving:${bericht}`}, 0)) as slot`.execute(trx);
        return rows[0]?.slot ? werk(opslagIn(trx, gemeente)) : undefined;
      });
  }
}
