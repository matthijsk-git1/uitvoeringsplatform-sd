import { sql, type Transaction } from 'kysely';
import { neemSlot } from '../../../berichtenverkeer/adapters/database/slot.js';
import { voorHulpOp, vroegsteLaatsteDag } from '../../../berichtenverkeer/domain/aanbod.js';
import { UITKOMSTEN_RETOUR } from '../../../berichtenverkeer/domain/verzending.js';
import type { Schema } from '../../../database/schema.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { vandaagInNederland } from '../../../klok.js';
import { personenopslagIn } from '../../../personen/adapters/database/personen-opslag.js';
import type { Aanbiedertoewijzingsopslag, Berichtaanleiding } from '../../application/aanbiedertoewijzingsopslag.js';
import { type BerichtMetVerloop, TOEWIJZINGSREDENEN, type Toewijzingstaak } from '../../domain/aanbiedertoewijzing.js';
import { EENHEDEN, FREQUENTIES } from '../../domain/besluit.js';
import { uitLijst } from './jeugd-opslag.js';
import { leesProductenPerAanbieder } from './producten-lezen.js';

// De toewijzing aan de aanbieder en de uitgaande wachtrij van Jeugd (R-044 en R-045; migratie 0052; ADR-0044, optie 2A). De app-rol
// schrijft een bericht en leest het niet terug; alleen de verzender leest de XML.

const AANLEIDINGEN = ['bekendmaking', 'opnieuw versturen'] as const satisfies readonly Berichtaanleiding[];

/** Eén slot per bericht: de verzender neemt het bij elke poging, de consulent bij het intrekken (R-044). */
export const slotOpBericht = (bericht: string): string => `jeugduitgaandbericht:${bericht}`;

/** De berichten van een toewijzing met wat ermee gebeurde, zonder de inhoud. */
export const berichtenMetVerloop = (trx: Transaction<Schema>) =>
  trx
    .selectFrom('jeugduitgaandbericht as b')
    .leftJoin('jeugdretourbericht as r', 'r.bericht', 'b.id')
    .leftJoinLateral(
      (eb) =>
        eb
          .selectFrom('jeugdverzendpoging as p')
          .select(({ fn }) => [
            fn.max('p.tijdstip').as('laatste'),
            sql<boolean | null>`bool_or(p.uitkomst = 'aangenomen')`.as('aangenomen'),
            fn.max('p.tijdstip').filterWhere('p.uitkomst', '=', 'onbekend').as('onbekend'),
          ])
          .whereRef('p.bericht', '=', 'b.id')
          .as('v'),
      (join) => join.onTrue(),
    )
    .select(({ exists, selectFrom }) =>
      exists(
        selectFrom('jeugdtaakafsluiting as s')
          .select('s.ingetrokken_bericht')
          .whereRef('s.ingetrokken_bericht', '=', 'b.id'),
      ).as('ingetrokken'),
    )
    .select([
      'b.id',
      'b.aanleiding',
      'b.gemaakt_op',
      'v.laatste',
      'v.aangenomen',
      'v.onbekend',
      'r.uitkomst',
      'r.retourcodes',
      'r.ontvangen_op',
    ])
    .orderBy('b.gemaakt_op')
    .orderBy('b.id');

export type Berichtrij = Awaited<ReturnType<ReturnType<typeof berichtenMetVerloop>['execute']>>[number];

const tijdstipUit = (waarde: Date | string | null): string | null =>
  waarde === null ? null : new Date(waarde).toISOString();

export const verloopUit = (rij: Berichtrij): BerichtMetVerloop => ({
  id: rij.id,
  aangenomen: rij.aangenomen ?? false,
  laatstePogingOp: tijdstipUit(rij.laatste),
  uitkomstOnbekendOp: tijdstipUit(rij.onbekend),
  ingetrokken: Boolean(rij.ingetrokken),
  retour:
    rij.uitkomst === null || rij.ontvangen_op === null
      ? null
      : {
          uitkomst: uitLijst(UITKOMSTEN_RETOUR, rij.uitkomst),
          codes: rij.retourcodes ?? [],
          ontvangenOp: rij.ontvangen_op.toISOString(),
        },
});

/** De taken over de toewijzing, in volgorde van tijd. */
export const toewijzingstaken = (trx: Transaction<Schema>) =>
  trx
    .selectFrom('jeugdtoewijzingstaak')
    .select(['id', 'bericht', 'reden', 'tijdstip'])
    .orderBy('tijdstip')
    .orderBy('id');

export const toewijzingstaakUit = (
  rij: Awaited<ReturnType<ReturnType<typeof toewijzingstaken>['execute']>>[number],
): Toewijzingstaak => ({
  id: rij.id,
  bericht: rij.bericht,
  reden: uitLijst(TOEWIJZINGSREDENEN, rij.reden),
  tijdstip: rij.tijdstip.toISOString(),
});

export function aanbiedertoewijzingsopslagIn(trx: Transaction<Schema>): Aanbiedertoewijzingsopslag {
  return {
    gemeentecode: async () =>
      (await trx.selectFrom('gemeente_instelling').select('gemeentecode').executeTakeFirst())?.gemeentecode ?? null,
    jeugdproduct: async (voorziening, aanbieder, ingangsdatum) => {
      const perioden = (await leesProductenPerAanbieder(trx, voorziening)).get(aanbieder) ?? [];
      const gevonden = voorHulpOp(perioden, ingangsdatum ?? vandaagInNederland());
      if (gevonden === undefined) return undefined;
      const { product, eersteDag } = gevonden;
      const rij = await trx
        .selectFrom('aanbieder')
        .select(['agb_code', 'laatste_dag'])
        .where('id', '=', aanbieder)
        .executeTakeFirstOrThrow();
      const stopt = rij.laatste_dag === null ? null : kalenderdatum(rij.laatste_dag);
      const { categorie, code } = product;
      const laatsteDag = vroegsteLaatsteDag(product.laatsteDag, stopt);
      return { aanbieder, agbCode: rij.agb_code, categorie, code, eersteDag, laatsteDag };
    },
    agbCodeVan: async (aanbieder) =>
      (await trx.selectFrom('aanbieder').select('agb_code').where('id', '=', aanbieder).executeTakeFirst())?.agb_code,
    bsnVan: (persoon) => personenopslagIn(trx).bsnVan(persoon),
    volgendToewijzingsnummer: async () => {
      const { rows } = await sql<{ nummer: string }>`select nextval('jeugdtoewijzingsnummer_reeks') as nummer`.execute(
        trx,
      );
      return Number(rows[0]?.nummer);
    },
    volgendeBerichtidentificatie: async () => {
      const { rows } = await sql<{
        nummer: string;
      }>`select nextval('jeugdberichtidentificatie_reeks') as nummer`.execute(trx);
      return String(rows[0]?.nummer);
    },
    aanbiedertoewijzing: async (aanvraag) => {
      const rij = await trx
        .selectFrom('jeugdaanbiedertoewijzing as t')
        .innerJoin('aanbieder as b', 'b.id', 't.aanbieder')
        .selectAll('t')
        .select('b.naam')
        .where('t.aanvraag', '=', aanvraag)
        .executeTakeFirst();
      if (rij === undefined) return undefined;
      const berichten = await berichtenMetVerloop(trx).where('b.toewijzing', '=', rij.id).execute();
      const taken = await toewijzingstaken(trx).where('toewijzing', '=', rij.id).execute();
      return {
        toewijzing: {
          id: rij.id,
          aanvraag: rij.aanvraag,
          toewijzingsnummer: rij.toewijzingsnummer,
          aanbieder: rij.aanbieder,
          categorie: rij.categorie,
          code: rij.code,
          toegewezenOp: rij.toegewezen_op.toISOString(),
          ingangsdatum: kalenderdatum(rij.ingangsdatum),
          einddatum: kalenderdatum(rij.einddatum),
          omvang: {
            volume: rij.omvang_volume,
            eenheid: uitLijst(EENHEDEN, rij.omvang_eenheid),
            frequentie: uitLijst(FREQUENTIES, rij.omvang_frequentie),
          },
          redenNietViaBerichtenverkeer: rij.reden_niet_via_berichtenverkeer,
          referentieAanbieder: rij.referentie_aanbieder,
          gezagsdrager: rij.gezagsdrager,
        },
        naamAanbieder: rij.naam,
        berichten: berichten.map((b) => ({
          ...verloopUit(b),
          aanleiding: uitLijst(AANLEIDINGEN, b.aanleiding),
          gemaaktOp: b.gemaakt_op.toISOString(),
        })),
        taken: taken.map(toewijzingstaakUit),
      };
    },
    vergrendelUitgaandBericht: async (bericht) => {
      await neemSlot(trx, slotOpBericht(bericht), true);
    },
    voegAanbiedertoewijzingToe: async (t) => {
      await trx
        .insertInto('jeugdaanbiedertoewijzing')
        .values({
          id: t.id,
          aanvraag: t.aanvraag,
          toewijzingsnummer: t.toewijzingsnummer,
          aanbieder: t.aanbieder,
          categorie: t.categorie,
          code: t.code,
          toegewezen_op: t.toegewezenOp,
          ingangsdatum: t.ingangsdatum,
          einddatum: t.einddatum,
          omvang_volume: t.omvang.volume,
          omvang_eenheid: t.omvang.eenheid,
          omvang_frequentie: t.omvang.frequentie,
          reden_niet_via_berichtenverkeer: t.redenNietViaBerichtenverkeer,
          referentie_aanbieder: t.referentieAanbieder,
          gezagsdrager: t.gezagsdrager,
        })
        .execute();
    },
    voegUitgaandBerichtToe: async ({ gemaaktOp, ...bericht }) => {
      await trx
        .insertInto('jeugduitgaandbericht')
        .values({ ...bericht, gemaakt_op: gemaaktOp })
        .execute();
    },
    voegToewijzingstaakToe: async (taak) => {
      await trx.insertInto('jeugdtoewijzingstaak').values(taak).execute();
    },
  };
}
