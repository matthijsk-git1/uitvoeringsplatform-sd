import { sql, type Transaction } from 'kysely';
import { leesCategorieen } from '../../../archief/adapters/database/bewaring-opslag.js';
import type { Schema } from '../../../database/schema.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { Jeugddossieropslag } from '../../application/jeugddossieropslag.js';

// Het sluiten en bewaren van een dossier van Jeugd (R-046; migratie 0053). Zoals bij de Wmo (R-034, ADR-0040, optie 2A) volgt de laatste
// vastlegging uit de audit; per objecttype zegt een andere tabel bij welke aanvraag een regel hoort. Wat een vastlegging is, beslist
// het domein.

/** Elk objecttype van Jeugd in de audit. Een test bewaakt dat er geen ontbreekt: dan zou de vroegste dag te vroeg zijn. */
export const OBJECTTYPES_VAN_HET_DOSSIER = [
  'jeugdaanvraag',
  'jeugdbeoordeling',
  'jeugdbesluit',
  'jeugddocument',
  'jeugdbericht',
  'jeugdtoewijzing',
  'jeugduitgaandbericht',
  'jeugdontvangenbericht',
] as const;

export const jeugddossieropslagIn = (trx: Transaction<Schema>, gemeente: GemeenteId): Jeugddossieropslag => ({
  voegSluitingToe: async ({ retourenGezien, ...sluiting }) => {
    await trx
      .insertInto('jeugdsluiting')
      .values({ ...sluiting, retouren_gezien: retourenGezien })
      .execute();
  },
  heeftOpenMail: async (aanvraag) =>
    (await trx
      .selectFrom('jeugdbericht as b')
      .select('b.id')
      .where('b.aanvraag', '=', aanvraag)
      .where(({ exists, not, selectFrom }) =>
        not(
          exists(
            selectFrom('jeugdkennisgeving as k')
              .select('k.bericht')
              .whereRef('k.bericht', '=', 'b.id')
              .where('k.uitkomst', '<>', 'mislukt'),
          ),
        ),
      )
      .limit(1)
      .executeTakeFirst()) !== undefined,
  bewaarcategorieen: () => leesCategorieen(trx, 'jeugd'),
  sporen: async (aanvraag) => {
    const { rows } = await sql<{
      tijdstip: Date;
      handeling: string;
      actortype: string;
      objecttype: string;
      doel: string;
    }>`
      with van_het_dossier as (
        select a.id from audit a
        where a.objecttype in ('jeugdaanvraag', 'jeugdbeoordeling', 'jeugdbesluit') and a.object_id = ${aanvraag}
        union all
        select a.id from audit a
        join jeugddocument d on d.id = a.object_id and d.aanvraag = ${aanvraag}
        where a.objecttype = 'jeugddocument'
        union all
        select a.id from audit a
        join jeugdbericht b on b.id = a.object_id and b.aanvraag = ${aanvraag}
        where a.objecttype = 'jeugdbericht'
        union all
        select a.id from audit a
        join jeugdaanbiedertoewijzing t on t.id = a.object_id and t.aanvraag = ${aanvraag}
        where a.objecttype = 'jeugdtoewijzing'
        union all
        select a.id from audit a
        join jeugduitgaandbericht u on u.id = a.object_id
        join jeugdaanbiedertoewijzing t on t.id = u.toewijzing and t.aanvraag = ${aanvraag}
        where a.objecttype = 'jeugduitgaandbericht'
        union all
        select a.id from audit a
        join jeugdverzoek v on v.bericht = a.object_id and v.aanvraag = ${aanvraag}
        where a.objecttype = 'jeugdontvangenbericht'
      )
      select a.tijdstip, a.handeling, a.actortype, a.objecttype, a.doel
      from van_het_dossier z
      join audit a on a.id = z.id
      where a.gemeente = ${gemeente}`.execute(trx);
    return rows.map((r) => ({ ...r, tijdstip: r.tijdstip.toISOString() }));
  },
});
