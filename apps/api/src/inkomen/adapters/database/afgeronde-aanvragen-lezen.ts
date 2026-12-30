import { sql, type Transaction } from 'kysely';
import { perSleutel } from '../../../database/per-sleutel.js';
import type { Schema } from '../../../database/schema.js';
import { dagInNederland } from '../../../kalender/domain/dag-in-nederland.js';
import { type Kalenderdatum, kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import type { AfgerondeAanvragen } from '../../application/inkomenswerkopslag.js';
import { standVanDeAanvulling } from '../../domain/aanvulling.js';
import { leesAanvullingen } from './aanvulling-opslag.js';

const dag = (tijdstip: Date) => dagInNederland(tijdstip.toISOString());

/** Niet behandelen telt niet mee: zo'n dossier is soms al na zes weken vernietigd (R-071), en dan klopt een terugblik van drie maanden niet. */
const SOORTEN = ['toekenning', 'afwijzing'];

/**
 * Wat er bij deze teams klaar is sinds een dag (R-085): het besluit op de aanvraag, en de betaling ervan. Eén vraag per tabel; geen naam, geen bedrag
 * en geen zaaknummer.
 */
export async function leesAfgerondeAanvragen(
  trx: Transaction<Schema>,
  teams: readonly string[],
  vanaf: Kalenderdatum,
): Promise<AfgerondeAanvragen> {
  if (teams.length === 0) return { besluiten: [], betalingen: [] };
  const besluiten = await trx
    .selectFrom('inkomensbesluit as b')
    .innerJoin('inkomensaanvraag as a', 'a.id', 'b.aanvraag')
    .innerJoin('geldende_inkomensbekendmaking as g', (j) =>
      j.onRef('g.aanvraag', '=', 'b.aanvraag').onRef('g.volgnummer', '=', 'b.volgnummer'),
    )
    .select(['a.id', 'a.team', 'a.datum_van_ontvangst', 'b.vastgesteld_op', 'g.bekendgemaakt_op'])
    .where('a.team', 'in', teams)
    .where('b.volgnummer', '=', 1)
    .where('b.soort', 'in', SOORTEN)
    .where('g.bekendgemaakt_op', '>=', vanaf)
    .execute();
  const aanvragen = besluiten.map((b) => b.id);
  const toewijzingen = perSleutel(
    await trx
      .selectFrom('inkomenstoewijzing')
      .select(['aanvraag as sleutel', 'tijdstip'])
      .where(sql<boolean>`aanvraag = any(${aanvragen})`)
      .orderBy('nummer')
      .execute(),
  );
  const aanbiedingen = perSleutel(
    await trx
      .selectFrom('inkomensaanbieding as ab')
      .leftJoin('inkomensterugsturing as t', (j) =>
        j
          .onRef('t.aanvraag', '=', 'ab.aanvraag')
          .onRef('t.volgnummer', '=', 'ab.volgnummer')
          .onRef('t.versie', '=', 'ab.versie'),
      )
      .select(['ab.aanvraag as sleutel', 'ab.tijdstip', 't.tijdstip as teruggestuurd'])
      .where(sql<boolean>`ab.aanvraag = any(${aanvragen})`)
      .where('ab.volgnummer', '=', 1)
      .orderBy('ab.tijdstip')
      .execute(),
  );
  const aanvullingen = await leesAanvullingen(trx, aanvragen);
  const betalingen = await trx
    .selectFrom('betaalantwoord as w')
    .innerJoin('betaalopdracht as o', 'o.kenmerk', 'w.kenmerk')
    .innerJoin('inkomensaanvraag as a', 'a.id', 'o.aanvraag')
    .innerJoin('geldende_inkomensbekendmaking as g', (j) =>
      j.onRef('g.aanvraag', '=', 'o.aanvraag').onRef('g.volgnummer', '=', 'o.besluit'),
    )
    .select(['a.team', 'g.bekendgemaakt_op', ({ fn }) => fn.max('w.ontvangen_op').as('uitgevoerd_op')])
    .where('a.team', 'in', teams)
    .where('o.besluit', '=', 1)
    .where('w.soort', '=', 'uitgevoerd')
    // Kwam het geld terug, dan was de betaling niet klaar.
    .where(({ not, exists, selectFrom }) =>
      not(
        exists(
          selectFrom('betaalantwoord as terug')
            .select('terug.kenmerk')
            .whereRef('terug.kenmerk', '=', 'w.kenmerk')
            .where('terug.soort', '=', 'teruggeboekt'),
        ),
      ),
    )
    .groupBy(['a.id', 'a.team', 'g.bekendgemaakt_op'])
    .having(({ fn }) => fn.max('w.ontvangen_op'), '>=', sql<Date>`${vanaf}::date - 1`)
    .execute();
  return {
    besluiten: besluiten.map((b) => {
      const vastgesteldOp = dag(b.vastgesteld_op);
      const aanvulling = aanvullingen.get(b.id);
      const eerste = toewijzingen(b.id)[0];
      return {
        team: b.team,
        ontvangenOp: kalenderdatum(b.datum_van_ontvangst),
        eersteConsulentOp: eerste ? dag(eerste.tijdstip) : null,
        stukken: aanvulling
          ? {
              gevraagdOp: aanvulling.verzoek.gevraagdOp,
              // Met het besluit hield het wachten hoe dan ook op.
              einde: standVanDeAanvulling(aanvulling, vastgesteldOp).einde ?? vastgesteldOp,
            }
          : null,
        aanbiedingen: aanbiedingen(b.id).map((ab) => ({
          op: dag(ab.tijdstip),
          teruggestuurdOp: ab.teruggestuurd && dag(ab.teruggestuurd),
        })),
        vastgesteldOp,
        bekendOp: kalenderdatum(b.bekendgemaakt_op),
      };
    }),
    betalingen: betalingen.map((b) => ({
      team: b.team,
      bekendOp: kalenderdatum(b.bekendgemaakt_op),
      uitgevoerdOp: dag(b.uitgevoerd_op),
    })),
  };
}
