import { sql, type Transaction } from 'kysely';
import { wachtOpStukken } from '../../../afwijzen/domain/aanvulling.js';
import { perSleutel } from '../../../database/per-sleutel.js';
import type { Schema } from '../../../database/schema.js';
import { dagInNederland } from '../../../kalender/domain/dag-in-nederland.js';
import { type Kalenderdatum, kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import type { AfgerondeAanvragen } from '../../application/jeugdwerkopslag.js';
import { geldendeAanvulling } from '../../domain/aanvulvraag.js';
import { type AanvullingRij, aanvullingUit, laatsteAanvulling } from './aanvulling-opslag.js';

/** Wachtte de gemeente bij het vaststellen nog, dan hield het toen op. */
function stukkenVan(rij: AanvullingRij | null, vastgesteldOp: Kalenderdatum) {
  const wacht = wachtOpStukken(geldendeAanvulling(aanvullingUit(rij)), vastgesteldOp);
  return wacht && { gevraagdOp: wacht.gevraagdOp, einde: wacht.einde ?? vastgesteldOp };
}

const dag = (tijdstip: Date) => dagInNederland(tijdstip.toISOString());

/** De dag waarop het besluit bekend was: digitaal meteen, en per post de dag van verzending (R-043). Null zolang de brief niet weg is. */
const bekendOp = sql<
  string | null
>`coalesce(v.verzonden_op, (b.bekendgemaakt_op at time zone 'Europe/Amsterdam')::date)`;

/** Wat er bij deze teams klaar is sinds een dag (R-084). Eén vraag per tabel; geen naam, en geen zaaknummer. */
export async function leesAfgerondeAanvragen(
  trx: Transaction<Schema>,
  teams: readonly string[],
  vanaf: Kalenderdatum,
): Promise<AfgerondeAanvragen> {
  if (teams.length === 0) return { besluiten: [], antwoorden: [] };
  const besluiten = await trx
    .selectFrom('jeugdbesluit as b')
    .innerJoin('jeugdaanvraag as a', 'a.id', 'b.aanvraag')
    .leftJoin('jeugdbesluit_verzending as v', 'v.aanvraag', 'b.aanvraag')
    .select(['a.id', 'a.team', 'a.datum_van_ontvangst', 'b.dagtekening', bekendOp.as('bekend_op')])
    .select(laatsteAanvulling.as('aanvulling'))
    .where('a.team', 'in', teams)
    .where(bekendOp, '>=', vanaf)
    .execute();
  const aanvragen = besluiten.map((b) => b.id);
  const wissels = perSleutel(
    await trx
      .selectFrom('jeugdtoewijzing')
      .select(['aanvraag as sleutel', 'consulent', 'tijdstip'])
      .where(sql<boolean>`aanvraag = any(${aanvragen})`)
      .orderBy('nummer')
      .execute(),
  );
  const aanbiedingen = perSleutel(
    await trx
      .selectFrom('jeugdaanbieding as ab')
      .leftJoin('jeugdterugsturing as t', (j) =>
        j
          .onRef('t.aanvraag', '=', 'ab.aanvraag')
          .onRef('t.concept', '=', 'ab.concept')
          .onRef('t.beoordeling', '=', 'ab.beoordeling'),
      )
      .select(['ab.aanvraag as sleutel', 'ab.tijdstip', 't.tijdstip as teruggestuurd'])
      .where(sql<boolean>`ab.aanvraag = any(${aanvragen})`)
      .orderBy('ab.tijdstip')
      .execute(),
  );
  const antwoorden = await trx
    .selectFrom('jeugdretourbericht as r')
    .innerJoin('jeugduitgaandbericht as u', 'u.id', 'r.bericht')
    .innerJoin('jeugdaanbiedertoewijzing as ta', 'ta.id', 'u.toewijzing')
    .innerJoin('jeugdaanvraag as a', 'a.id', 'ta.aanvraag')
    .innerJoin('jeugdbesluit as b', 'b.aanvraag', 'a.id')
    .leftJoin('jeugdbesluit_verzending as v', 'v.aanvraag', 'b.aanvraag')
    .select(['a.team', bekendOp.as('bekend_op'), ({ fn }) => fn.min('r.ontvangen_op').as('goedgekeurd_op')])
    .where('a.team', 'in', teams)
    .where('r.uitkomst', '=', 'goedgekeurd')
    .groupBy(['ta.id', 'a.team', 'v.verzonden_op', 'b.bekendgemaakt_op'])
    .having(({ fn }) => fn.min('r.ontvangen_op'), '>=', sql<Date>`${vanaf}::date - 1`)
    .execute();
  return {
    besluiten: besluiten.flatMap((b) =>
      b.bekend_op === null
        ? []
        : [
            {
              team: b.team,
              ontvangenOp: kalenderdatum(b.datum_van_ontvangst),
              wissels: wissels(b.id).map((w) => ({ op: dag(w.tijdstip), metConsulent: w.consulent !== null })),
              aanbiedingen: aanbiedingen(b.id).map((ab) => ({
                op: dag(ab.tijdstip),
                teruggestuurdOp: ab.teruggestuurd && dag(ab.teruggestuurd),
              })),
              stukken: stukkenVan(b.aanvulling, kalenderdatum(b.dagtekening)),
              vastgesteldOp: kalenderdatum(b.dagtekening),
              bekendOp: kalenderdatum(b.bekend_op),
            },
          ],
    ),
    antwoorden: antwoorden.flatMap((a) =>
      a.bekend_op === null
        ? []
        : [{ team: a.team, bekendOp: kalenderdatum(a.bekend_op), goedgekeurdOp: dag(a.goedgekeurd_op) }],
    ),
  };
}
