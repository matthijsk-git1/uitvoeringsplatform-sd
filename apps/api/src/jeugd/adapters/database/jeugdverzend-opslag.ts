import { sql, type Transaction } from 'kysely';
import { auditrij } from '../../../audit/audittrail.js';
import { neemSlot } from '../../../berichtenverkeer/adapters/database/slot.js';
import type { Verzendtransacties } from '../../../berichtenverkeer/application/verzendproces.js';
import { opnieuwAlsTransportfoutVoor, UITKOMSTEN_POGING } from '../../../berichtenverkeer/domain/verzending.js';
import type { Schema } from '../../../database/schema.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import { parseBsn } from '../../../personen/domain/koppelen.js';
import type { Jeugdverzendopslag } from '../../application/jeugdverzender.js';
import {
  berichtenMetVerloop,
  slotOpBericht,
  toewijzingstaakUit,
  toewijzingstaken,
  verloopUit,
} from './aanbiedertoewijzing-opslag.js';
import { uitLijst, voegVaststellingToe } from './jeugd-opslag.js';

// De uitgaande wachtrij van Jeugd voor de verzender (R-044 en R-045; ADR-0044, optie 2A; migratie 0052, 0055, 0071 en 0072). Draait als de
// rol ketenverzender_<gemeente>. Over het gezin leest ze alleen twee views, en alleen zolang het bericht niet is aangenomen:
// `jeugdbericht_te_verzenden` met wat de toets van het gezag nodig heeft, en `jeugdberichtinhoud_te_verzenden` met de JW301 zelf. Een
// BSN gaat niet verder dan de gezagsbron en de keten.
// Twee verzenders tegelijk: elk bericht pas na een eigen slot; wie het niet krijgt, slaat het bericht over.

/** [P] Hoogstens zoveel berichten per gemeente per ronde, per soort werk; de rest volgt in de volgende ronde. */
const PER_RONDE = 100;

/**
 * [P] Zoveel keer langer wacht een bericht als het gezag er volgens de bron niet meer is: dat verandert zelden, en elke toets is een
 * vraag over een gezin. Zweeg de bron, dan geldt de gewone wachttijd.
 */
const LANGER_NA_NEE = 12;

function opslagIn(trx: Transaction<Schema>, gemeente: GemeenteId): Jeugdverzendopslag {
  return {
    bericht: (id) =>
      trx
        .selectFrom('jeugduitgaandbericht as b')
        .select(['b.id', 'b.identificatie', 'b.dagtekening'])
        .where('b.id', '=', id)
        // Trok de consulent het in nadat deze ronde begon, dan is er voor de verzender geen bericht meer (R-044).
        .where(({ exists, not, selectFrom }) =>
          not(
            exists(
              selectFrom('jeugdtaakafsluiting as s')
                .select('s.ingetrokken_bericht')
                .whereRef('s.ingetrokken_bericht', '=', 'b.id'),
            ),
          ),
        )
        .executeTakeFirst(),
    inhoud: async (id) =>
      (await trx.selectFrom('jeugdberichtinhoud_te_verzenden').select('inhoud').where('id', '=', id).executeTakeFirst())
        ?.inhoud,
    pogingen: async (bericht) =>
      (
        await trx
          .selectFrom('jeugdverzendpoging')
          .select(['uitkomst', 'tijdstip'])
          .where('bericht', '=', bericht)
          .orderBy('volgnummer')
          .execute()
      ).map((r) => ({ uitkomst: uitLijst(UITKOMSTEN_POGING, r.uitkomst), tijdstip: r.tijdstip.toISOString() })),
    heeftRetourbericht: async (bericht) =>
      (await trx
        .selectFrom('jeugdretourbericht')
        .select('bericht')
        .where('bericht', '=', bericht)
        .executeTakeFirst()) !== undefined,
    teToetsen: async (bericht) => {
      const rij = await trx
        .selectFrom('jeugdbericht_te_verzenden')
        // Niet meer dan de toets van het gezag nodig heeft: de geboortedatum telt niet (R-039).
        .select(['aanvraag', 'ouder', 'bsn_ouder', 'jeugdige', 'bsn_jeugdige', 'geblokkeerd'])
        .where('id', '=', bericht)
        .executeTakeFirst();
      if (rij === undefined) return undefined;
      const { aanvraag, ouder, jeugdige } = rij;
      if (aanvraag === null || ouder === null || jeugdige === null) return null;
      return {
        aanvraag,
        ouder,
        bsnOuder: parseBsn(rij.bsn_ouder ?? ''),
        jeugdige,
        bsnJeugdige: parseBsn(rij.bsn_jeugdige ?? ''),
        geblokkeerd: rij.geblokkeerd,
      };
    },
    verloopVan: async (bericht) => ({
      bericht: verloopUit(await berichtenMetVerloop(trx).where('b.id', '=', bericht).executeTakeFirstOrThrow()),
      taken: (await toewijzingstaken(trx).where('bericht', '=', bericht).execute()).map(toewijzingstaakUit),
    }),
    voegToewijzingstaakToe: async ({ bericht, reden, tijdstip }) => {
      const { toewijzing } = await trx
        .selectFrom('jeugduitgaandbericht')
        .select('toewijzing')
        .where('id', '=', bericht)
        .executeTakeFirstOrThrow();
      if (toewijzing === null) return false;
      await trx.insertInto('jeugdtoewijzingstaak').values({ toewijzing, bericht, reden, tijdstip }).execute();
      return true;
    },
    voegVaststellingToe: (vaststelling) => voegVaststellingToe(trx, vaststelling),
    voegPogingToe: async (poging) => {
      await trx.insertInto('jeugdverzendpoging').values(poging).execute();
    },
    legUitkomstVast: async (bericht, volgnummer, uitkomst) => {
      const { numUpdatedRows } = await trx
        .updateTable('jeugdverzendpoging')
        .set({ uitkomst })
        .where('bericht', '=', bericht)
        .where('volgnummer', '=', volgnummer)
        .where('uitkomst', '=', 'onbekend')
        .executeTakeFirstOrThrow();
      if (numUpdatedRows !== 1n) throw new Error('Geen verzendpoging zonder uitkomst om vast te leggen');
    },
    voegRetourberichtToe: async (retour) => {
      await trx
        .insertInto('jeugdretourbericht')
        .values({
          bericht: retour.bericht,
          uitkomst: retour.uitkomst,
          retourcodes: [...retour.retourcodes],
          identificatie_retour: retour.identificatieRetour,
          dagtekening_retour: retour.dagtekeningRetour,
          ontvangen_op: retour.ontvangenOp,
        })
        .execute();
    },
    schrijfAudit: async (regel) => {
      await trx.insertInto('audit').values(auditrij(gemeente, regel)).execute();
    },
  };
}

export class JeugdverzendOpslag implements Verzendtransacties<Jeugdverzendopslag> {
  constructor(private readonly databases: GemeenteDatabases) {}

  async teVersturen(gemeente: GemeenteId, nu: string, opnieuwNaSeconden: number): Promise<string[]> {
    const vanaf = (seconden: number) => new Date(opnieuwAlsTransportfoutVoor(nu, seconden));
    const rijen = await this.databases
      .voor(gemeente)
      .selectFrom('jeugdbericht_te_verzenden as b')
      .select('b.id')
      .where(({ exists, not, selectFrom }) =>
        not(
          exists(
            selectFrom('jeugdverzendpoging as p')
              .select(sql`1`.as('een'))
              .whereRef('p.bericht', '=', 'b.id')
              .where('p.tijdstip', '>', vanaf(opnieuwNaSeconden)),
          ),
        ),
      )
      .where((b) =>
        b.or([
          b('b.getoetst_op', 'is', null),
          b('b.getoetste_uitkomst', '=', 'bevoegd'),
          b.and([
            b('b.getoetste_uitkomst', '=', 'bron niet bereikbaar'),
            b('b.getoetst_op', '<=', vanaf(opnieuwNaSeconden)),
          ]),
          b('b.getoetst_op', '<=', vanaf(opnieuwNaSeconden * LANGER_NA_NEE)),
        ]),
      )
      .orderBy('b.gemaakt_op')
      .orderBy('b.id')
      .limit(PER_RONDE)
      .execute();
    return rijen.map((r) => r.id);
  }

  async wachtendOpRetour(gemeente: GemeenteId): Promise<string[]> {
    const rijen = await this.databases
      .voor(gemeente)
      .selectFrom('jeugdverzendpoging as p')
      .innerJoin('jeugduitgaandbericht as b', 'b.id', 'p.bericht')
      .leftJoin('jeugdretourbericht as r', 'r.bericht', 'p.bericht')
      .select('p.bericht')
      .where('p.uitkomst', '=', 'aangenomen')
      .where('r.bericht', 'is', null)
      // Op een retourbericht van de gemeente zelf (JW316, R-110) komt geen antwoord.
      .where('b.ontvangen', 'is', null)
      // [A] De oudste aanname eerst, zoals bij de Wmo; vóór een echte keten moet de verzender rouleren ([Q] in ADR-0038).
      .orderBy('p.tijdstip')
      .orderBy('p.bericht')
      .limit(PER_RONDE)
      .execute();
    return rijen.map((r) => r.bericht);
  }

  async metSlot<T>(
    gemeente: GemeenteId,
    bericht: string,
    werk: (opslag: Jeugdverzendopslag) => Promise<T>,
    wacht = false,
  ): Promise<T | undefined> {
    return this.databases
      .voor(gemeente)
      .transaction()
      .execute(async (trx) => {
        return (await neemSlot(trx, slotOpBericht(bericht), wacht)) ? werk(opslagIn(trx, gemeente)) : undefined;
      });
  }
}
