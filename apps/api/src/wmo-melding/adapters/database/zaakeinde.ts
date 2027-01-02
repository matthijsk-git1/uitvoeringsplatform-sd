import { type ExpressionBuilder, type Kysely, sql, type Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import { INTREKWEGEN } from '../../../intrekking/domain/intrekking.js';
import { dagInNederland } from '../../../kalender/domain/dag-in-nederland.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { SOORTEN_ONTVANGER } from '../../../zaakeinde/domain/doorsturen.js';
import { SLUITREDENEN } from '../../../zaakeinde/domain/sluiten.js';
import type { Sluithandeling, VastgelegdeDoorsturing, Zaakeindepoort } from '../../application/meldingpoort.js';
import type { EindeZonderBesluit } from '../../application/poorten.js';

// Doorsturen, sluiten en heropenen in de database (R-091 en R-092 van wmo-aanvraag; migratie 0135). Of een zaak nu gesloten is, zegt alleen de
// view `gesloten_melding`; elke lijst gebruikt `isGesloten`.

/** De kolom met de melding, per query die `isGesloten` gebruikt. Vaste tekst: er komt nooit een waarde in. */
const MELDINGKOLOM = { 'melding.id': sql`melding.id`, 'm.id': sql`m.id`, 'a.melding': sql`a.melding` } as const;

/**
 * Is de melding in deze kolom nu gesloten? Ook voor de rol teambeheer_<gemeente>, die van de view alleen de melding en het tijdstip leest, en voor
 * de lijst Besluiten van wmo-aanvraag.
 */
export const isGesloten = (kolom: keyof typeof MELDINGKOLOM) =>
  sql<boolean>`exists (select 1 from gesloten_melding g where g.melding = ${MELDINGKOLOM[kolom]})`;

/** Is de zaak van deze aanvraag doorgestuurd? Dan vraagt haar besluit niets meer. */
export const isDoorgestuurd = (eb: ExpressionBuilder<Schema & { a: Schema['aanvraag'] }, 'a'>) =>
  eb.exists(eb.selectFrom('doorsturing as d').select('d.melding').whereRef('d.melding', '=', 'a.melding'));

/**
 * Ontstond deze taak na het sluiten? Wat er vóór het sluiten openstond, hoeft niet meer, tot de zaak weer opengaat. Wat er daarna nog binnenkomt,
 * zoals een correctieverzoek van de cliënt, telt wel. Zonder sluiting telt elke taak.
 */
export const nietStilgelegd = (eb: ExpressionBuilder<Schema, 'taak'>) =>
  eb.not(
    eb.exists(
      eb
        .selectFrom('gesloten_melding as g')
        .select('g.melding')
        .whereRef('g.melding', '=', 'taak.melding')
        .whereRef('g.gesloten_op', '>=', 'taak.aangemaakt'),
    ),
  );

/** Hoe de zaak zonder besluit eindigde, zolang dat zo is. Hoogstens een van beide: een gesloten zaak gaat niet door en omgekeerd. */
export async function eindeVan(
  db: Kysely<Schema> | Transaction<Schema>,
  melding: string,
): Promise<EindeZonderBesluit | null> {
  const doorsturing = await db
    .selectFrom('doorsturing')
    .select('doorgestuurd_op')
    .where('melding', '=', melding)
    .executeTakeFirst();
  if (doorsturing !== undefined) return { soort: 'doorgestuurd', op: kalenderdatum(doorsturing.doorgestuurd_op) };
  const sluiting = await db
    .selectFrom('gesloten_melding')
    .select('gesloten_op')
    .where('melding', '=', melding)
    .executeTakeFirst();
  return sluiting === undefined
    ? null
    : { soort: 'gesloten', op: dagInNederland(new Date(sluiting.gesloten_op).toISOString()) };
}

function uit<T extends string>(lijst: readonly T[], waarde: string | null): T {
  const gevonden = lijst.find((w) => w === waarde);
  if (gevonden === undefined) throw new Error('Onbekende waarde bij het einde van een zaak in de database');
  return gevonden;
}

export function zaakeindepoortIn(trx: Transaction<Schema>): Zaakeindepoort {
  return {
    eindeVan: (melding) => eindeVan(trx, melding),
    doorsturing: async (melding): Promise<VastgelegdeDoorsturing | undefined> => {
      const rij = await trx.selectFrom('doorsturing').selectAll().where('melding', '=', melding).executeTakeFirst();
      return (
        rij && {
          soort: uit(SOORTEN_ONTVANGER, rij.soort),
          naar: rij.naar,
          doorgestuurdOp: kalenderdatum(rij.doorgestuurd_op),
          reden: rij.reden,
          door: rij.actor,
          op: new Date(rij.tijdstip).toISOString(),
        }
      );
    },
    voegDoorsturingToe: async (melding, d) => {
      await trx
        .insertInto('doorsturing')
        .values({
          melding,
          soort: d.soort,
          naar: d.naar,
          doorgestuurd_op: d.doorgestuurdOp,
          reden: d.reden,
          actor: d.door,
          tijdstip: d.op,
        })
        .execute();
    },
    sluithandelingen: async (melding) => {
      const rijen = await trx
        .selectFrom('zaaksluiting')
        .selectAll()
        .where('melding', '=', melding)
        .orderBy('volgnummer')
        .execute();
      return rijen.map((rij): Sluithandeling => {
        const op = new Date(rij.tijdstip).toISOString();
        const vast = { volgnummer: rij.volgnummer, door: rij.actor, op };
        if (rij.handeling === 'heropend') return { ...vast, handeling: 'heropend', bijAanvraag: rij.bij_aanvraag };
        return {
          ...vast,
          handeling: 'gesloten',
          sluiting: {
            reden: uit(SLUITREDENEN, rij.reden),
            geslotenOp: dagInNederland(op),
            latenWeten:
              rij.laten_weten_op === null
                ? null
                : { dag: kalenderdatum(rij.laten_weten_op), weg: uit(INTREKWEGEN, rij.weg) },
            andereZaak: rij.andere_zaak,
          },
        };
      });
    },
    voegSluithandelingToe: async (melding, h) => {
      await trx
        .insertInto('zaaksluiting')
        .values({
          melding,
          volgnummer: h.volgnummer,
          handeling: h.handeling,
          ...(h.handeling === 'gesloten'
            ? {
                reden: h.sluiting.reden,
                laten_weten_op: h.sluiting.latenWeten?.dag ?? null,
                weg: h.sluiting.latenWeten?.weg ?? null,
                andere_zaak: h.sluiting.andereZaak,
              }
            : { bij_aanvraag: h.bijAanvraag }),
          actor: h.door,
          tijdstip: h.op,
        })
        .execute();
    },
    zaakLooptDoor: async (zaaknummer, cliënt, nietDeze) => {
      // `nowait`: sluiten twee consulenten elk de zaak van de ander, dan krijgt er een 503 in plaats van een deadlock (ADR-0033).
      const rij = await trx
        .selectFrom('melding')
        .select(['melding.id', 'melding.status'])
        .where('melding.zaaknummer', '=', zaaknummer)
        .where('melding.id', '<>', nietDeze)
        .where((eb) =>
          eb.exists(
            eb
              .selectFrom('betrokkenheid as b')
              .select('b.melding')
              .whereRef('b.melding', '=', 'melding.id')
              .where('b.rol', '=', 'cliënt')
              .where('b.persoon', '=', cliënt),
          ),
        )
        .forNoKeyUpdate()
        .noWait()
        .executeTakeFirst();
      // Pas na de lock gelezen: daarvóór kan een ander haar net sluiten.
      return rij !== undefined && rij.status !== 'afgerond' && (await eindeVan(trx, rij.id)) === null;
    },
    heeftEindebericht: async (melding, soort, op) =>
      (await trx
        .selectFrom('bericht')
        .select('id')
        .where('melding', '=', melding)
        .where('soort', '=', soort)
        .where('toegankelijk_op', '=', sql<Date>`${op}::timestamptz`)
        .executeTakeFirst()) !== undefined,
    naamVanMedewerker: async (medewerker) =>
      (await trx.selectFrom('medewerker').select('weergavenaam').where('id', '=', medewerker).executeTakeFirst())
        ?.weergavenaam ?? null,
  };
}
