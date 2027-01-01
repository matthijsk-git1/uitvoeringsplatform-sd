import type { Transaction } from 'kysely';
import { REACTIEWEGEN } from '../../../afwijzen/domain/reactieverzoek.js';
import { UITSTELWEGEN } from '../../../afwijzen/domain/uitstel.js';
import type { Schema } from '../../../database/schema.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import type { Jeugdwerkopslag } from '../../application/jeugdwerkopslag.js';
import { uitLijst } from './jeugd-opslag.js';

// R-094 De vragen om een reactie en het uitstel (migratie 0132). Lezen en toevoegen; er verandert niets.

type Opslag = Pick<
  Jeugdwerkopslag,
  'reactieverzoeken' | 'voegReactieverzoekToe' | 'voegReactieToe' | 'uitstel' | 'voegUitstelToe'
>;

export const reactieopslagIn = (trx: Transaction<Schema>): Opslag => ({
  reactieverzoeken: async (aanvraag) =>
    (
      await trx
        .selectFrom('jeugdreactieverzoek as v')
        .leftJoin('jeugdreactie as r', (join) =>
          join.onRef('r.aanvraag', '=', 'v.aanvraag').onRef('r.volgnummer', '=', 'v.volgnummer'),
        )
        .select(['v.volgnummer', 'v.afwijking', 'v.gevraagd_op', 'v.uiterlijk', 'v.kanaal', 'v.tijdstip'])
        .select(['r.gereageerd_op', 'r.weg', 'r.inhoud'])
        .where('v.aanvraag', '=', aanvraag)
        .orderBy('v.volgnummer')
        .execute()
    ).map((r) => ({
      volgnummer: r.volgnummer,
      afwijking: r.afwijking,
      gevraagdOp: kalenderdatum(r.gevraagd_op),
      uiterlijk: kalenderdatum(r.uiterlijk),
      kanaal: uitLijst(['portaal', 'post'], r.kanaal),
      tijdstip: r.tijdstip.toISOString(),
      reactie:
        r.gereageerd_op === null || r.inhoud === null
          ? null
          : { gereageerdOp: kalenderdatum(r.gereageerd_op), weg: uitLijst(REACTIEWEGEN, r.weg), inhoud: r.inhoud },
    })),
  voegReactieverzoekToe: async (v) => {
    await trx
      .insertInto('jeugdreactieverzoek')
      .values({
        aanvraag: v.aanvraag,
        volgnummer: v.volgnummer,
        afwijking: v.afwijking,
        gevraagd_op: v.gevraagdOp,
        uiterlijk: v.uiterlijk,
        kanaal: v.kanaal,
        actor: v.actor,
        tijdstip: v.tijdstip,
      })
      .execute();
  },
  voegReactieToe: async (r) => {
    await trx
      .insertInto('jeugdreactie')
      .values({
        aanvraag: r.aanvraag,
        volgnummer: r.volgnummer,
        gereageerd_op: r.gereageerdOp,
        weg: r.weg,
        inhoud: r.inhoud,
        actor: r.actor,
        tijdstip: r.tijdstip,
      })
      .execute();
  },
  uitstel: async (aanvraag) =>
    (
      await trx
        .selectFrom('jeugdbeslisuitstel')
        .select(['ingestemd_op', 'weg', 'eerste_dag', 'laatste_dag'])
        .where('aanvraag', '=', aanvraag)
        .orderBy('volgnummer')
        .execute()
    ).map((u) => ({
      ingestemdOp: kalenderdatum(u.ingestemd_op),
      weg: uitLijst(UITSTELWEGEN, u.weg),
      eersteDag: kalenderdatum(u.eerste_dag),
      laatsteDag: kalenderdatum(u.laatste_dag),
    })),
  voegUitstelToe: async (u) => {
    await trx
      .insertInto('jeugdbeslisuitstel')
      .values({
        aanvraag: u.aanvraag,
        volgnummer: u.volgnummer,
        ingestemd_op: u.ingestemdOp,
        weg: u.weg,
        eerste_dag: u.eersteDag,
        laatste_dag: u.laatsteDag,
        actor: u.actor,
        tijdstip: u.tijdstip,
      })
      .execute();
  },
});
