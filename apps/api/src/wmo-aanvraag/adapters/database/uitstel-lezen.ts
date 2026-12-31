import { type Kysely, sql } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import type { VastgelegdUitstel } from '../../application/beschikkingopslag.js';
import { UITSTELWEGEN, type Uitstelperiode } from '../../../afwijzen/domain/uitstel.js';

// Uitstel waarmee de cliënt schriftelijk instemde (R-089; migratie 0130), het oudste eerst. Voor de aanvraag zelf met alles erbij, en voor de
// termijnen van een melding (R-009 van wmo-melding) alleen de dagen, voor alle zaken in één query.

export async function uitstelVan(db: Kysely<Schema>, aanvraag: string): Promise<VastgelegdUitstel[]> {
  const rijen = await db
    .selectFrom('beslisuitstel')
    .select(['volgnummer', 'ingestemd_op', 'weg', 'eerste_dag', 'laatste_dag', 'actor', 'tijdstip'])
    .where('aanvraag', '=', aanvraag)
    .orderBy('volgnummer')
    .execute();
  return rijen.map((r) => {
    const weg = UITSTELWEGEN.find((w) => w === r.weg);
    if (weg === undefined) throw new Error('Onbekende manier van instemmen met uitstel in de database');
    return {
      volgnummer: r.volgnummer,
      ingestemdOp: kalenderdatum(r.ingestemd_op),
      weg,
      eersteDag: kalenderdatum(r.eerste_dag),
      laatsteDag: kalenderdatum(r.laatste_dag),
      door: r.actor,
      op: new Date(r.tijdstip).toISOString(),
    };
  });
}

/** Het uitstel per melding. Een melding zonder uitstel staat er niet in. */
export async function uitstelBij(
  db: Kysely<Schema>,
  meldingen: readonly string[],
): Promise<ReadonlyMap<string, readonly Uitstelperiode[]>> {
  if (meldingen.length === 0) return new Map();
  const rijen = await db
    .selectFrom('beslisuitstel as u')
    .innerJoin('aanvraag as a', 'a.id', 'u.aanvraag')
    .select(['a.melding', 'u.ingestemd_op', 'u.eerste_dag', 'u.laatste_dag'])
    .where(sql<boolean>`a.melding = any(${[...meldingen]})`)
    .orderBy('u.aanvraag')
    .orderBy('u.volgnummer')
    .execute();
  const per = new Map<string, Uitstelperiode[]>();
  for (const r of rijen) {
    const periode = {
      ingestemdOp: kalenderdatum(r.ingestemd_op),
      eersteDag: kalenderdatum(r.eerste_dag),
      laatsteDag: kalenderdatum(r.laatste_dag),
    };
    per.set(r.melding, [...(per.get(r.melding) ?? []), periode]);
  }
  return per;
}
