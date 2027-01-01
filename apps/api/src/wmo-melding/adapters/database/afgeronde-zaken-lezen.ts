import { sql, type Kysely } from 'kysely';
import { perSleutel } from '../../../database/per-sleutel.js';
import type { Schema } from '../../../database/schema.js';
import { dagInNederland } from '../../../kalender/domain/dag-in-nederland.js';
import { type Kalenderdatum, kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { type Aanvulling, wachtOpStukken } from '../../../afwijzen/domain/aanvulling.js';
import { aanvullingBij } from '../../../wmo-aanvraag/adapters/database/aanvulling-lezen.js';
import type { AfgerondeZaken } from '../../application/stappen-bekijken.js';

/** Wachtte de gemeente bij het vaststellen nog, dan hield het toen op. */
function stukkenVan(aanvulling: Aanvulling | undefined, vastgesteldOp: Kalenderdatum) {
  const wacht = wachtOpStukken(aanvulling, vastgesteldOp);
  return wacht && { gevraagdOp: wacht.gevraagdOp, einde: wacht.einde ?? vastgesteldOp };
}

const dag = (tijdstip: Date) => dagInNederland(tijdstip.toISOString());

/** De dag waarop het besluit bekend was: digitaal meteen, en per post de dag van verzending (R-031 van wmo-aanvraag). Null zolang de brief niet weg is. */
const bekendOp = sql<
  string | null
>`coalesce(v.verzonden_op, (b.bekendgemaakt_op at time zone 'Europe/Amsterdam')::date)`;

/** Wat er bij deze teams klaar is sinds een dag (R-086). Eén vraag per tabel; geen naam, en geen zaaknummer. */
export async function leesAfgerondeZaken(
  db: Kysely<Schema>,
  teams: readonly string[],
  vanaf: Kalenderdatum,
): Promise<AfgerondeZaken> {
  const besluiten = await db
    .selectFrom('beschikking as b')
    .innerJoin('aanvraag as a', 'a.id', 'b.aanvraag')
    .innerJoin('melding as m', 'm.id', 'a.melding')
    .leftJoin('beschikking_verzending as v', 'v.aanvraag', 'b.aanvraag')
    .select(['m.id as melding', 'm.team', 'm.meldingsdatum', 'a.id as aanvraag', 'a.aanvraagdatum', 'b.dagtekening'])
    .select(['b.vastgesteld_op', bekendOp.as('bekend_op')])
    .where('m.team', 'in', teams)
    .where(bekendOp, '>=', vanaf)
    .execute();
  const meldingen = besluiten.map((b) => b.melding);
  const aanvragen = besluiten.map((b) => b.aanvraag);
  const wissels = perSleutel(
    await db
      .selectFrom('toewijzing')
      .select(['melding as sleutel', 'consulent', 'tijdstip'])
      .where(sql<boolean>`melding = any(${meldingen})`)
      .orderBy('tijdstip')
      .orderBy('id')
      .execute(),
  );
  const verslagen = perSleutel(
    await db
      .selectFrom('verslagversie as vv')
      .innerJoin('verslag as vs', 'vs.id', 'vv.verslag')
      .select(['vs.melding as sleutel', 'vv.verstrekt_op'])
      .where(sql<boolean>`vs.melding = any(${meldingen})`)
      .orderBy('vv.versie')
      .execute(),
  );
  const aanbiedingen = perSleutel(
    await db
      .selectFrom('aanbieding as ab')
      .leftJoin('toets as t', (j) =>
        j.onRef('t.aanvraag', '=', 'ab.aanvraag').onRef('t.volgnummer', '=', 'ab.volgnummer'),
      )
      .select(['ab.aanvraag as sleutel', 'ab.aangeboden_op', 'ab.toets', 't.getoetst_op', 't.uitkomst'])
      .where(sql<boolean>`ab.aanvraag = any(${aanvragen})`)
      .orderBy('ab.volgnummer')
      .execute(),
  );
  const aanvullingen = await aanvullingBij(db, meldingen);
  const antwoorden = await db
    .selectFrom('retourbericht as r')
    .innerJoin('uitgaand_bericht as u', 'u.id', 'r.bericht')
    .innerJoin('toewijzing_aanbieder as ta', 'ta.id', 'u.toewijzing')
    .innerJoin('aanvraag as a', 'a.id', 'ta.aanvraag')
    .innerJoin('melding as m', 'm.id', 'a.melding')
    .innerJoin('beschikking as b', 'b.aanvraag', 'a.id')
    .leftJoin('beschikking_verzending as v', 'v.aanvraag', 'b.aanvraag')
    .select(['m.team', bekendOp.as('bekend_op'), ({ fn }) => fn.min('r.ontvangen_op').as('goedgekeurd_op')])
    .where('m.team', 'in', teams)
    .where('r.uitkomst', '=', 'goedgekeurd')
    .groupBy(['ta.id', 'm.team', 'v.verzonden_op', 'b.bekendgemaakt_op'])
    .having(({ fn }) => fn.min('r.ontvangen_op'), '>=', sql<Date>`${vanaf}::date - 1`)
    .execute();
  return {
    besluiten: besluiten.flatMap((b) =>
      b.bekend_op === null
        ? []
        : [
            {
              team: b.team,
              ontvangenOp: kalenderdatum(b.meldingsdatum),
              wissels: wissels(b.melding).map((w) => ({ op: dag(w.tijdstip), metConsulent: w.consulent !== null })),
              verslagen: verslagen(b.melding).map((v) => dag(v.verstrekt_op)),
              aanvraagOp: kalenderdatum(b.aanvraagdatum),
              stukken: stukkenVan(aanvullingen.get(b.melding), kalenderdatum(b.dagtekening)),
              aanbiedingen: aanbiedingen(b.aanvraag).map((ab) => ({
                op: dag(ab.aangeboden_op),
                toetsen: ab.toets === 'altijd' || ab.getoetst_op !== null,
                toets:
                  ab.getoetst_op === null
                    ? null
                    : { op: dag(ab.getoetst_op), goedgekeurd: ab.uitkomst === 'goedgekeurd' },
              })),
              vastgesteldOp: b.vastgesteld_op === null ? kalenderdatum(b.dagtekening) : dag(b.vastgesteld_op),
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
