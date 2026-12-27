import type { Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import type { BekendgemaaktBesluit } from '../../application/inkomensopslag.js';
import type { BesluitInDeReeks, NieuweBekendmaking, Vastgelegd } from '../../application/inkomenswerkopslag.js';
import { type Bekendmaking, BEKENDMAKINGSKANALEN } from '../../domain/bekendmaking.js';
import type { VastgesteldBesluit } from '../../domain/inkomensbesluit.js';
import { uitLijst } from './uit-lijst.js';

// Hoe en wanneer een besluit over bijzondere bijstand is bekendgemaakt (migratie 0099; R-068, ADR-0047). Alleen lezen en toevoegen.

const bekendmakingUit = (rij: { kanaal: string; bekendgemaakt_op: string; bezwaar_tot: string }): Bekendmaking => ({
  kanaal: uitLijst(BEKENDMAKINGSKANALEN, rij.kanaal),
  bekendgemaaktOp: kalenderdatum(rij.bekendgemaakt_op),
  bezwaarTot: kalenderdatum(rij.bezwaar_tot),
});

export async function leesBekendmaking(
  trx: Transaction<Schema>,
  aanvraag: string,
  volgnummer: number,
): Promise<Bekendmaking | undefined> {
  const rij = await trx
    .selectFrom('inkomensbekendmaking')
    .select(['kanaal', 'bekendgemaakt_op', 'bezwaar_tot'])
    .where('aanvraag', '=', aanvraag)
    .where('volgnummer', '=', volgnummer)
    .executeTakeFirst();
  return rij && bekendmakingUit(rij);
}

export async function schrijfBekendmaking(trx: Transaction<Schema>, b: Vastgelegd & NieuweBekendmaking): Promise<void> {
  await trx
    .insertInto('inkomensbekendmaking')
    .values({
      aanvraag: b.aanvraag,
      volgnummer: b.volgnummer,
      kanaal: b.kanaal,
      bekendgemaakt_op: b.bekendgemaaktOp,
      bezwaar_tot: b.bezwaarTot,
      actor: b.actor,
      tijdstip: b.tijdstip,
    })
    .execute();
}

export async function leesBekendgemaakteBesluiten(
  trx: Transaction<Schema>,
  aanvragen: readonly string[],
): Promise<ReadonlyMap<string, readonly BekendgemaaktBesluit[]>> {
  const per = new Map<string, BekendgemaaktBesluit[]>();
  if (aanvragen.length === 0) return per;
  const rijen = await trx
    .selectFrom('inkomensbekendmaking as k')
    .innerJoin('inkomensbesluit as b', (join) =>
      join.onRef('b.aanvraag', '=', 'k.aanvraag').onRef('b.volgnummer', '=', 'k.volgnummer'),
    )
    .select(['k.aanvraag', 'k.volgnummer', 'k.kanaal', 'k.bekendgemaakt_op', 'k.bezwaar_tot', 'b.tekst'])
    .where('k.aanvraag', 'in', aanvragen)
    .orderBy('k.volgnummer')
    .execute();
  for (const rij of rijen) {
    // De momentopname zoals `schrijfInkomensbesluit` haar opsloeg; niemand kan haar daarna wijzigen.
    const tekst = rij.tekst as VastgesteldBesluit;
    const besluit = { ...tekst, volgnummer: rij.volgnummer, ...bekendmakingUit(rij) };
    per.set(rij.aanvraag, [...(per.get(rij.aanvraag) ?? []), besluit]);
  }
  return per;
}

/** Elk vastgesteld besluit bij deze aanvraag, op volgorde; ook als het nog verstuurd moet worden. */
export async function leesVastgesteldeBesluiten(
  trx: Transaction<Schema>,
  aanvraag: string,
): Promise<readonly BesluitInDeReeks[]> {
  const rijen = await trx
    .selectFrom('inkomensbesluit as b')
    .leftJoin('inkomensbekendmaking as k', (join) =>
      join.onRef('k.aanvraag', '=', 'b.aanvraag').onRef('k.volgnummer', '=', 'b.volgnummer'),
    )
    .select(['b.volgnummer', 'b.tekst', 'k.kanaal', 'k.bekendgemaakt_op', 'k.bezwaar_tot'])
    .where('b.aanvraag', '=', aanvraag)
    .orderBy('b.volgnummer')
    .execute();
  return rijen.map(({ volgnummer, tekst, kanaal, bekendgemaakt_op, bezwaar_tot }) => ({
    volgnummer,
    besluit: tekst as VastgesteldBesluit,
    bekendmaking:
      kanaal === null || bekendgemaakt_op === null || bezwaar_tot === null
        ? undefined
        : bekendmakingUit({ kanaal, bekendgemaakt_op, bezwaar_tot }),
  }));
}

export const heeftBesluit = async (trx: Transaction<Schema>, aanvraag: string): Promise<boolean> =>
  (await trx
    .selectFrom('inkomensbesluit')
    .select('volgnummer')
    .where('aanvraag', '=', aanvraag)
    .limit(1)
    .executeTakeFirst()) !== undefined;
