import { sql } from 'kysely';
import { auditrij } from '../../../audit/audittrail.js';
import { neemSlot } from '../../../berichtenverkeer/adapters/database/slot.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import type { Ontvangstopslag, Ontvangsttransacties, Verzoekenbron } from '../../application/jeugdontvanger.js';
import type { Berichtkenmerk } from '../../domain/verzoek.js';
import { zonderDatabasefout } from './jeugd-opslag.js';

// Wat er van een aanbieder binnenkomt (R-110; migratie 0137). Draait als de rol ketenverzender_<gemeente>: die voegt een ontvangen bericht toe, maar leest de inhoud
// niet terug. Verwerken doet de API.

export class OntvangstOpslag implements Ontvangsttransacties {
  constructor(private readonly databases: GemeenteDatabases) {}

  metSlot<T>(
    gemeente: GemeenteId,
    { afzender, identificatie }: Berichtkenmerk,
    werk: (opslag: Ontvangstopslag) => Promise<T>,
  ): Promise<T> {
    return zonderDatabasefout(() =>
      this.databases
        .voor(gemeente)
        .transaction()
        .execute(async (trx) => {
          await neemSlot(trx, `jeugdontvangenbericht:${afzender}:${identificatie}`, true);
          return werk({
            eerder: async (kenmerk) =>
              (
                await trx
                  .selectFrom('jeugdontvangenbericht')
                  .select('dagtekening')
                  .where('afzender', '=', kenmerk.afzender)
                  .where('identificatie', '=', kenmerk.identificatie)
                  .execute()
              ).map((r) => r.dagtekening),
            gemeentecode: async () =>
              (await trx.selectFrom('gemeente_instelling').select('gemeentecode').executeTakeFirst())?.gemeentecode ??
              null,
            kentAanbieder: async (agbCode) =>
              (await trx.selectFrom('aanbieder').select('id').where('agb_code', '=', agbCode).executeTakeFirst()) !==
              undefined,
            volgendeBerichtidentificatie: async () => {
              const { rows } = await sql<{
                nummer: string;
              }>`select nextval('jeugdberichtidentificatie_reeks') as nummer`.execute(trx);
              return String(rows[0]?.nummer);
            },
            voegOntvangenToe: async ({ id, kenmerk, inhoud, retourcodes, ontvangenOp }) => {
              await trx
                .insertInto('jeugdontvangenbericht')
                .values({
                  id,
                  soort: 'JW315',
                  afzender: kenmerk.afzender,
                  identificatie: kenmerk.identificatie,
                  dagtekening: kenmerk.dagtekening,
                  inhoud,
                  uitkomst: retourcodes.length === 0 ? 'goedgekeurd' : 'afgekeurd',
                  retourcodes: [...retourcodes],
                  ontvangen_op: ontvangenOp,
                })
                .execute();
            },
            zetAntwoordKlaar: async ({ gemaaktOp, ...antwoord }) => {
              await trx
                .insertInto('jeugduitgaandbericht')
                .values({ ...antwoord, aanleiding: 'bericht ontvangen', gemaakt_op: gemaaktOp })
                .execute();
            },
            schrijfAudit: async (regel) => {
              await trx.insertInto('audit').values(auditrij(gemeente, regel)).execute();
            },
          });
        }),
    );
  }
}

/** Wat de nagebootste aanbieder stuurde (migratie 0137). Vervalt met de nabootsing: bij een echte keten komt hier het ophalen bij VECOZO. */
export class NagebootsteVerzoeken implements Verzoekenbron {
  constructor(private readonly databases: GemeenteDatabases) {}

  wachtend(gemeente: GemeenteId, hoogstens: number): Promise<{ id: string; inhoud: string }[]> {
    return this.databases
      .voor(gemeente)
      .selectFrom('nagebootst_verzoekbericht')
      .select(['id', 'inhoud'])
      .orderBy('verstuurd_op')
      .orderBy('id')
      .limit(hoogstens)
      .execute();
  }

  async bevestig(gemeente: GemeenteId, id: string): Promise<void> {
    await this.databases.voor(gemeente).deleteFrom('nagebootst_verzoekbericht').where('id', '=', id).execute();
  }
}
