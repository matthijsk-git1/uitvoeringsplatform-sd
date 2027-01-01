import { type Kysely, sql } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { REACTIEWEGEN } from '../../../afwijzen/domain/reactieverzoek.js';
import type { VastgelegdeAanvulling } from '../../application/beschikkingopslag.js';

// De vraag om aanvulling met wat er binnenkwam (R-090; migratie 0133), voor één aanvraag of voor een lijst meldingen in twee queries.

/** Per melding. Een melding zonder vraag om aanvulling staat er niet in. */
export async function aanvullingBij(
  db: Kysely<Schema>,
  meldingen: readonly string[],
): Promise<ReadonlyMap<string, VastgelegdeAanvulling>> {
  if (meldingen.length === 0) return new Map();
  const verzoeken = await db
    .selectFrom('aanvulverzoek as v')
    .innerJoin('aanvraag as a', 'a.id', 'v.aanvraag')
    .select([
      'a.melding',
      'v.aanvraag',
      'v.stukken',
      'v.gevraagd_op',
      'v.uiterlijk',
      'v.kanaal',
      'v.actor',
      'v.tijdstip',
    ])
    .where(sql<boolean>`a.melding = any(${[...meldingen]})`)
    .execute();
  if (verzoeken.length === 0) return new Map();
  const ontvangsten = await db
    .selectFrom('aanvulontvangst')
    .select(['aanvraag', 'stuk', 'ontvangen_op', 'weg', 'actor', 'tijdstip'])
    .where(sql<boolean>`aanvraag = any(${verzoeken.map((v) => v.aanvraag)})`)
    .orderBy('stuk')
    .execute();
  return new Map(
    verzoeken.map((v) => [
      v.melding,
      {
        verzoek: {
          stukken: v.stukken,
          gevraagdOp: kalenderdatum(v.gevraagd_op),
          uiterlijk: kalenderdatum(v.uiterlijk),
          kanaal: v.kanaal === 'post' ? 'post' : 'portaal',
          door: v.actor,
          op: new Date(v.tijdstip).toISOString(),
        },
        ontvangen: ontvangsten
          .filter((o) => o.aanvraag === v.aanvraag)
          .map((o) => ({
            stuk: o.stuk,
            ontvangenOp: kalenderdatum(o.ontvangen_op),
            weg: wegUit(o.weg),
            door: o.actor,
            op: new Date(o.tijdstip).toISOString(),
          })),
      },
    ]),
  );
}

export async function aanvullingVan(db: Kysely<Schema>, aanvraag: string): Promise<VastgelegdeAanvulling | undefined> {
  const bij = await db.selectFrom('aanvraag').select('melding').where('id', '=', aanvraag).executeTakeFirst();
  return bij && (await aanvullingBij(db, [bij.melding])).get(bij.melding);
}

function wegUit(waarde: string) {
  const weg = REACTIEWEGEN.find((w) => w === waarde);
  if (weg === undefined) throw new Error('Onbekende manier van ontvangen in de database');
  return weg;
}
