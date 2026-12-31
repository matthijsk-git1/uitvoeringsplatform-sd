import { leesSignaalgrenzen } from '../../../signaalgrens/adapters/database/signaalgrens-lezen.js';
import { type Kysely, sql, type Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import { aanvullingBij } from '../../../wmo-aanvraag/adapters/database/aanvulling-lezen.js';
import { uitstelBij } from '../../../wmo-aanvraag/adapters/database/uitstel-lezen.js';
import type { Termijnfeiten } from '../../application/zaakkop.js';

/** De eerste verstrekking van het verslag, de aanvraagdatum, het uitstel en de vraag om aanvulling bij één melding, en de signaalgrenzen, zoals de werkvoorraad ze leest (R-013, R-025). */
export async function termijnfeitenVan(
  db: Kysely<Schema> | Transaction<Schema>,
  melding: string,
): Promise<Termijnfeiten> {
  const verstrekking = await db
    .selectFrom('verslagversie')
    .innerJoin('verslag', 'verslag.id', 'verslagversie.verslag')
    .select((eb) => eb.fn.min('verslagversie.verstrekt_op').as('eerste'))
    .where('verslag.melding', '=', melding)
    .executeTakeFirst();
  const aanvraag = await db
    .selectFrom('aanvraag')
    .select(sql<string>`to_char(aanvraagdatum, 'YYYY-MM-DD')`.as('datum'))
    .where('melding', '=', melding)
    .executeTakeFirst();
  return {
    eersteVerstrekking: verstrekking?.eerste ? new Date(verstrekking.eerste).toISOString() : null,
    aanvraagdatum: aanvraag?.datum ?? null,
    uitstel: aanvraag === undefined ? [] : ((await uitstelBij(db, [melding])).get(melding) ?? []),
    aanvulling: aanvraag === undefined ? undefined : (await aanvullingBij(db, [melding])).get(melding),
    signaalgrenzen: await leesSignaalgrenzen(db),
  };
}
