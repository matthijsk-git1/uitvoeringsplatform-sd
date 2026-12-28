import type { Kysely } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import type { EerderToegewezen } from '../../domain/herverdelen.js';

/** Per melding wie haar had en heeft, op volgorde van toewijzen en met de weergavenaam; rijen zonder consulent blijven weg (R-010, AUD-067). */
export async function toewijzingenVan(
  db: Kysely<Schema>,
  meldingen: readonly string[],
): Promise<Map<string, EerderToegewezen[]>> {
  const per = new Map<string, EerderToegewezen[]>(meldingen.map((id) => [id, []]));
  if (meldingen.length === 0) return per;
  const rijen = await db
    .selectFrom('toewijzing')
    .leftJoin('medewerker', 'medewerker.id', 'toewijzing.consulent')
    .select(['toewijzing.melding', 'toewijzing.consulent', 'medewerker.weergavenaam'])
    .where('toewijzing.melding', 'in', [...per.keys()])
    .where('toewijzing.consulent', 'is not', null)
    .orderBy('toewijzing.tijdstip')
    .orderBy('toewijzing.id')
    .execute();
  for (const { melding, consulent, weergavenaam } of rijen) {
    if (consulent !== null) per.get(melding)?.push({ consulent, naam: weergavenaam });
  }
  return per;
}
