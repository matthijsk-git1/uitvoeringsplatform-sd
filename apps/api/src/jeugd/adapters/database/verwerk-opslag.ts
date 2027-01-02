import { neemSlot } from '../../../berichtenverkeer/adapters/database/slot.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import type { TeVerwerkenBericht, Verwerkopslag, Verwerktransacties } from '../../application/verzoeken-verwerken.js';
import { jeugdopslagIn, zonderDatabasefout } from './jeugd-opslag.js';

// Van een bewaard verzoek een zaak maken (R-110, R-111; migratie 0138), als de app-rol.

export class VerwerkOpslag implements Verwerktransacties {
  constructor(private readonly databases: GemeenteDatabases) {}

  async teVerwerken(gemeente: GemeenteId, hoogstens: number): Promise<TeVerwerkenBericht[]> {
    const rijen = await zonderDatabasefout(() =>
      this.databases
        .voor(gemeente)
        .selectFrom('jeugdontvangenbericht as b')
        .select(['b.id', 'b.inhoud', 'b.ontvangen_op'])
        .where('b.uitkomst', '=', 'goedgekeurd')
        .where(({ exists, not, selectFrom }) =>
          not(exists(selectFrom('jeugdverzoek as v').select('v.id').whereRef('v.bericht', '=', 'b.id'))),
        )
        .orderBy('b.ontvangen_op')
        .orderBy('b.id')
        .limit(hoogstens)
        .execute(),
    );
    // De inhoud van een goedgekeurd bericht is er altijd (een check in migratie 0138).
    return rijen.map((r) => ({ id: r.id, inhoud: r.inhoud ?? '', ontvangenOp: r.ontvangen_op.toISOString() }));
  }

  binnen<T>(gemeente: GemeenteId, werk: (opslag: Verwerkopslag) => Promise<T>): Promise<T> {
    return zonderDatabasefout(() =>
      this.databases
        .voor(gemeente)
        .transaction()
        .execute(async (trx) => {
          const { personen, jeugdteam, voegBetrokkenheidToe, schrijfAudit } = jeugdopslagIn(trx, gemeente);
          return werk({
            personen,
            jeugdteam,
            voegBetrokkenheidToe,
            schrijfAudit,
            vergrendelBericht: async (bericht) => {
              await neemSlot(trx, `jeugdverzoek:${bericht}`, true);
            },
            isVerwerkt: async (bericht) =>
              (await trx.selectFrom('jeugdverzoek').select('id').where('bericht', '=', bericht).executeTakeFirst()) !==
              undefined,
            aanbiederMet: async (agbCode) =>
              (
                await trx
                  .selectFrom('aanbieder')
                  .select('id')
                  .where('agb_code', '=', agbCode)
                  .orderBy('id')
                  .executeTakeFirst()
              )?.id,
            voegZaakToe: async (z) => {
              await trx
                .insertInto('jeugdaanvraag')
                .values({
                  id: z.id,
                  team: z.team,
                  weg: 'verwijzing',
                  ontvangen_op: z.ontvangenOp,
                  datum_van_ontvangst: z.datumVanOntvangst,
                  voorziening: z.voorziening,
                  hulpvraag: null,
                  instemming_portaal_op: null,
                })
                .execute();
            },
            voegVerzoekToe: async ({ uitkomst, product, ...v }) => {
              await trx
                .insertInto('jeugdverzoek')
                .values({
                  id: v.id,
                  bericht: v.bericht,
                  volgnummer: v.volgnummer,
                  aanvraag: 'aanvraag' in uitkomst ? uitkomst.aanvraag : null,
                  reden_zonder_zaak: 'reden' in uitkomst ? uitkomst.reden : null,
                  aanbieder: v.aanbieder,
                  referentie: product.referentie,
                  gezagsdrager_bekend: v.gezagsdragerBekend,
                  verwijzer_type: product.verwijzer.type,
                  verwijzer_naam: product.verwijzer.naam,
                  verwijzer_code: product.verwijzer.code,
                  categorie: product.categorie,
                  code: product.code,
                  ingangsdatum: product.ingangsdatum,
                  einddatum: product.einddatum,
                  omvang_volume: product.omvang?.volume ?? null,
                  omvang_eenheid: product.omvang?.eenheid ?? null,
                  omvang_frequentie: product.omvang?.frequentie ?? null,
                  budget: product.budget,
                  commentaar: product.commentaar,
                  verwerkt_op: v.verwerktOp,
                })
                .execute();
            },
          });
        }),
    );
  }
}
