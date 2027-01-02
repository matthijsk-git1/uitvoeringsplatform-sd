import { sql, type Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { Jeugdspoor } from '../../application/jeugdopslag.js';

// De auditregels bij aanvragen jeugdhulp, voor "Wie zag mijn gegevens" (R-024 van wmo-melding; ADR-0036, aanvulling 2026-12-30). De use case geeft alleen de
// aanvragen die deze ouder nu mag zien. De audit kent geen kolom voor de aanvraag, dus de query maakt eerst uit de eigen tabellen de precieze object-ID's en
// zoekt dan met de index op (objecttype, object_id). Van een bericht of document alleen het ID, nooit de inhoud.

export const IN_DE_LIJST = [
  'jeugdaanvraag',
  'jeugdbeoordeling',
  'jeugdbesluit',
  'jeugddocument',
  'jeugdbericht',
  'jeugdtoewijzing',
  'jeugduitgaandbericht',
] as const;

/** Wat hier bewust niet komt, en waarom. Een test eist dat elk objecttype van Jeugd in één van de twee staat. */
export const NIET_IN_DE_LIJST = {
  jeugdontvangenbericht:
    'een verzoek van een aanbieder (R-110): zo’n zaak heeft geen aanvrager en staat bij niemand in het portaal (R-111)',
  jeugdproduct: 'inrichting van de gemeente (R-050), geen inwoner',
  jeugdraadplegingen: 'de ouder bekeek deze lijst; wat hij zelf deed, staat er nooit in (WZ5 A)',
} as const;

type Rij = Omit<Jeugdspoor, 'tijdstip' | 'aanvraag'> & { tijdstip: Date; bij: string };

export async function leesSporen(
  trx: Transaction<Schema>,
  gemeente: GemeenteId,
  aanvragen: readonly string[],
): Promise<readonly Jeugdspoor[]> {
  const { rows } = await sql<Rij>`
    with object (objecttype, object_id, bij, aanbieder) as (
      select s.objecttype, a.id, a.id, null::text
        from jeugdaanvraag a cross join (values ('jeugdaanvraag'), ('jeugdbeoordeling'), ('jeugdbesluit')) as s (objecttype)
        where a.id = any(${[...aanvragen]}::text[])
      union all
      select 'jeugddocument', d.id, d.aanvraag, null from jeugddocument d where d.aanvraag = any(${[...aanvragen]}::text[])
      union all
      select 'jeugdbericht', b.id, b.aanvraag, null from jeugdbericht b where b.aanvraag = any(${[...aanvragen]}::text[])
      union all
      select 'jeugdtoewijzing', t.id, t.aanvraag, p.naam
        from jeugdaanbiedertoewijzing t join aanbieder p on p.id = t.aanbieder
        where t.aanvraag = any(${[...aanvragen]}::text[])
      union all
      select 'jeugduitgaandbericht', u.id, t.aanvraag, p.naam
        from jeugduitgaandbericht u
        join jeugdaanbiedertoewijzing t on t.id = u.toewijzing
        join aanbieder p on p.id = t.aanbieder
        where t.aanvraag = any(${[...aanvragen]}::text[])
    )
    select a.tijdstip, a.actor, a.actortype, a.handeling, a.doel, a.objecttype, o.bij, o.aanbieder
    from object o
    join audit a on a.objecttype = o.objecttype and a.object_id = o.object_id
    where a.gemeente = ${gemeente}
    order by a.id`.execute(trx);
  return rows.map(({ bij, ...r }) => ({ ...r, aanvraag: bij, tijdstip: r.tijdstip.toISOString() }));
}
