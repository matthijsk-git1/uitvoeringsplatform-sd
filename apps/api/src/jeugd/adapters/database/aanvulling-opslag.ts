import { sql, type Transaction } from 'kysely';
import { REACTIEWEGEN } from '../../../afwijzen/domain/reactieverzoek.js';
import type { Schema } from '../../../database/schema.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import type { Jeugdwerkopslag } from '../../application/jeugdwerkopslag.js';
import type { Jeugdaanvulling } from '../../domain/aanvulvraag.js';

// R-094 De vraag om aanvulling met wat er binnenkwam (migratie 0134). Lezen en toevoegen; er verandert niets.

/** Als JSON uit de database, of null zonder vraag. */
export interface AanvullingRij {
  readonly volgnummer: number;
  readonly stukken: string[];
  readonly gevraagdOp: string;
  readonly uiterlijk: string;
  readonly kanaal: string;
  readonly tijdstip: string;
  readonly geopendOp: string | null;
  readonly ontvangen: readonly { stuk: number; ontvangenOp: string; weg: string; op: string }[];
}

/**
 * De laatste vraag van de aanvraag `a` in de query eromheen. Ze telt in elke beslistermijn en hoort dus bij de aanvraag zelf, zoals het uitstel. `geopendOp` is
 * de eerste dag waarop de consulent de brief kon openen: toen had de ouder het gezag (R-039).
 */
export const laatsteAanvulling = sql<AanvullingRij | null>`(
  select json_build_object(
    'volgnummer', v.volgnummer, 'stukken', v.stukken, 'gevraagdOp', v.gevraagd_op, 'uiterlijk', v.uiterlijk, 'kanaal', v.kanaal,
    'tijdstip', v.tijdstip,
    'geopendOp', case when v.kanaal = 'post' then (
      select min((b.tijdstip at time zone 'Europe/Amsterdam')::date) from jeugdbevoegdheid b
      where b.aanvraag = v.aanvraag and b.handeling = 'aanvulbrief openen' and b.uitkomst = 'bevoegd' and b.tijdstip >= v.tijdstip) end,
    'ontvangen', coalesce((
      select json_agg(json_build_object('stuk', o.stuk, 'ontvangenOp', o.ontvangen_op, 'weg', o.weg, 'op', o.tijdstip) order by o.stuk)
      from jeugdaanvulontvangst o where o.aanvraag = v.aanvraag and o.volgnummer = v.volgnummer), '[]'::json))
  from jeugdaanvulverzoek v where v.aanvraag = a.id order by v.volgnummer desc limit 1)`;

export function aanvullingUit(rij: AanvullingRij | null): Jeugdaanvulling | null {
  if (rij === null) return null;
  return {
    verzoek: {
      volgnummer: rij.volgnummer,
      stukken: rij.stukken,
      gevraagdOp: kalenderdatum(rij.gevraagdOp),
      uiterlijk: kalenderdatum(rij.uiterlijk),
      kanaal: rij.kanaal === 'post' ? 'post' : 'portaal',
      tijdstip: new Date(rij.tijdstip).toISOString(),
    },
    geopendOp: rij.geopendOp === null ? null : kalenderdatum(rij.geopendOp),
    ontvangen: rij.ontvangen.map((o) => ({
      stuk: o.stuk,
      ontvangenOp: kalenderdatum(o.ontvangenOp),
      weg: wegUit(o.weg),
      op: new Date(o.op).toISOString(),
    })),
  };
}

function wegUit(waarde: string) {
  const weg = REACTIEWEGEN.find((w) => w === waarde);
  if (weg === undefined) throw new Error('Onbekende manier van ontvangen in een tabel van Jeugd');
  return weg;
}

export const aanvulopslagIn = (
  trx: Transaction<Schema>,
): Pick<Jeugdwerkopslag, 'voegAanvulverzoekToe' | 'voegOntvangstToe'> => ({
  voegAanvulverzoekToe: async (v) => {
    await trx
      .insertInto('jeugdaanvulverzoek')
      .values({
        aanvraag: v.aanvraag,
        volgnummer: v.volgnummer,
        stukken: [...v.stukken],
        gevraagd_op: v.gevraagdOp,
        uiterlijk: v.uiterlijk,
        kanaal: v.kanaal,
        actor: v.actor,
        tijdstip: v.tijdstip,
      })
      .execute();
  },
  voegOntvangstToe: async (o) => {
    await trx
      .insertInto('jeugdaanvulontvangst')
      .values({
        aanvraag: o.aanvraag,
        volgnummer: o.volgnummer,
        stuk: o.stuk,
        ontvangen_op: o.ontvangenOp,
        weg: o.weg,
        actor: o.actor,
        tijdstip: o.tijdstip,
      })
      .execute();
  },
});
