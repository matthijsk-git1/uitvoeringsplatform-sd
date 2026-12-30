import { sql, type Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import type { Stapmomenten } from '../../application/inkomenswerkopslag.js';

/**
 * De momenten waaruit volgt in welke stap een aanvraag ligt (R-085), alleen lezen. Eén vraag per tabel voor de hele lijst: bij de betaalopdracht staat
 * geen index op elke aanvraag, dus per aanvraag zoeken zou telkens de hele tabel lezen.
 */
export async function leesStapmomenten(
  trx: Transaction<Schema>,
  aanvragen: readonly string[],
): Promise<ReadonlyMap<string, Stapmomenten>> {
  const deze = [...aanvragen];
  const toegewezen = await trx
    .selectFrom('inkomensaanvraag as a')
    .leftJoin('inkomenstoewijzing as t', 't.aanvraag', 'a.id')
    .select(['a.id as aanvraag', ({ fn }) => fn.min('t.tijdstip').as('eerste')])
    .where(sql<boolean>`a.id = any(${deze})`)
    .groupBy('a.id')
    .execute();
  const aangeboden = await trx
    .selectFrom('inkomensaanbieding')
    .select(({ fn }) => [
      'aanvraag',
      fn.max('tijdstip').filterWhere('volgnummer', '=', 1).as('eerste'),
      fn.max('tijdstip').filterWhere('volgnummer', '>', 1).as('later'),
    ])
    .where(sql<boolean>`aanvraag = any(${deze})`)
    .groupBy('aanvraag')
    .execute();
  const teruggestuurd = await trx
    .selectFrom('inkomensterugsturing')
    .select(({ fn }) => [
      'aanvraag',
      fn.max('tijdstip').filterWhere('volgnummer', '=', 1).as('eerste'),
      fn.max('tijdstip').filterWhere('volgnummer', '>', 1).as('later'),
    ])
    .where(sql<boolean>`aanvraag = any(${deze})`)
    .groupBy('aanvraag')
    .execute();
  const vastgesteld = await trx
    .selectFrom('inkomensbesluit')
    .select(['aanvraag', 'vastgesteld_op'])
    .where(sql<boolean>`aanvraag = any(${deze})`)
    .where('volgnummer', '=', 1)
    .execute();
  const betaling = await trx
    .selectFrom('betaalopdracht as o')
    .leftJoin('betaalantwoord as w', (join) =>
      join.onRef('w.kenmerk', '=', 'o.kenmerk').on('w.soort', 'in', ['geweigerd', 'teruggeboekt']),
    )
    .select(({ fn }) => [
      'o.aanvraag',
      fn.max('w.ontvangen_op').as('niet_betaald'),
      fn.max('o.klaargezet_op').filterWhere('o.vervangt', 'is not', null).as('vervangend'),
    ])
    .where(sql<boolean>`o.aanvraag = any(${deze})`)
    .groupBy('o.aanvraag')
    .execute();

  const per = <T extends { aanvraag: string }>(rijen: readonly T[]) => new Map(rijen.map((r) => [r.aanvraag, r]));
  const bij = {
    aangeboden: per(aangeboden),
    terug: per(teruggestuurd),
    vast: per(vastgesteld),
    betaling: per(betaling),
  };
  const iso = (tijdstip: Date | null | undefined) => tijdstip?.toISOString() ?? null;
  return new Map(
    toegewezen.map(({ aanvraag, eerste }) => [
      aanvraag,
      {
        eersteConsulent: iso(eerste),
        aangeboden: iso(bij.aangeboden.get(aanvraag)?.eerste),
        teruggestuurd: iso(bij.terug.get(aanvraag)?.eerste),
        vastgesteld: iso(bij.vast.get(aanvraag)?.vastgesteld_op),
        laterAangeboden: iso(bij.aangeboden.get(aanvraag)?.later),
        laterTeruggestuurd: iso(bij.terug.get(aanvraag)?.later),
        nietBetaald: iso(bij.betaling.get(aanvraag)?.niet_betaald),
        vervangendeOpdracht: iso(bij.betaling.get(aanvraag)?.vervangend),
      },
    ]),
  );
}
