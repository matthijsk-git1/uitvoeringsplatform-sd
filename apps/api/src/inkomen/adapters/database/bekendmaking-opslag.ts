import type { Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import { dagInNederland } from '../../../kalender/domain/dag-in-nederland.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import type { BekendgemaaktBesluit } from '../../application/inkomensopslag.js';
import type {
  BesluitInDeReeks,
  NieuweBekendmaking,
  NieuweVerzendverbetering,
  Vastgelegd,
} from '../../application/inkomenswerkopslag.js';
import {
  type Bekendmaking,
  BEKENDMAKINGSKANALEN,
  type BekendmakingVoorDeConsulent,
  naVerbetering,
  type Verzendverbetering,
  voorDeInwoner,
} from '../../domain/bekendmaking.js';
import type { VastgesteldBesluit } from '../../domain/inkomensbesluit.js';
import { uitLijst } from './uit-lijst.js';

// Hoe en wanneer een besluit over bijzondere bijstand is bekendgemaakt (migraties 0099 en 0115; R-068, ADR-0047). Alleen lezen en toevoegen.

const bekendmakingUit = (rij: { kanaal: string; bekendgemaakt_op: string; bezwaar_tot: string }): Bekendmaking => ({
  kanaal: uitLijst(BEKENDMAKINGSKANALEN, rij.kanaal),
  bekendgemaaktOp: kalenderdatum(rij.bekendgemaakt_op),
  bezwaarTot: kalenderdatum(rij.bezwaar_tot),
});

const besluitsleutel = (rij: { aanvraag: string; volgnummer: number }): string => `${rij.volgnummer}/${rij.aanvraag}`;

/** De verbeteringen van de dag van verzending, per besluit en op volgorde (V-I33). */
async function leesVerbeteringen(
  trx: Transaction<Schema>,
  aanvragen: readonly string[],
): Promise<ReadonlyMap<string, readonly Verzendverbetering[]>> {
  const per = new Map<string, Verzendverbetering[]>();
  const rijen = await trx
    .selectFrom('inkomensbekendmaking_verbetering')
    .select(['aanvraag', 'volgnummer', 'bekendgemaakt_op', 'bezwaar_tot', 'reden', 'tijdstip'])
    .where('aanvraag', 'in', aanvragen)
    .orderBy('nummer')
    .execute();
  for (const rij of rijen) {
    const verbetering = {
      bekendgemaaktOp: kalenderdatum(rij.bekendgemaakt_op),
      bezwaarTot: kalenderdatum(rij.bezwaar_tot),
      verbeterdOp: dagInNederland(rij.tijdstip.toISOString()),
      reden: rij.reden,
    };
    per.set(besluitsleutel(rij), [...(per.get(besluitsleutel(rij)) ?? []), verbetering]);
  }
  return per;
}

export async function leesBekendmaking(
  trx: Transaction<Schema>,
  aanvraag: string,
  volgnummer: number,
): Promise<BekendmakingVoorDeConsulent | undefined> {
  const rij = await trx
    .selectFrom('inkomensbekendmaking')
    .select(['kanaal', 'bekendgemaakt_op', 'bezwaar_tot'])
    .where('aanvraag', '=', aanvraag)
    .where('volgnummer', '=', volgnummer)
    .executeTakeFirst();
  if (rij === undefined) return undefined;
  const verbeteringen = await leesVerbeteringen(trx, [aanvraag]);
  return naVerbetering(bekendmakingUit(rij), verbeteringen.get(besluitsleutel({ aanvraag, volgnummer })) ?? []);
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

export async function schrijfVerzendverbetering(
  trx: Transaction<Schema>,
  v: Vastgelegd & NieuweVerzendverbetering,
): Promise<void> {
  await trx
    .insertInto('inkomensbekendmaking_verbetering')
    .values({
      aanvraag: v.aanvraag,
      volgnummer: v.volgnummer,
      nummer: v.nummer,
      bekendgemaakt_op: v.bekendgemaaktOp,
      bezwaar_tot: v.bezwaarTot,
      reden: v.reden,
      actor: v.actor,
      tijdstip: v.tijdstip,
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
  const verbeteringen = await leesVerbeteringen(trx, aanvragen);
  for (const rij of rijen) {
    const bekendmaking = naVerbetering(bekendmakingUit(rij), verbeteringen.get(besluitsleutel(rij)) ?? []);
    // De momentopname zoals `schrijfInkomensbesluit` haar opsloeg; niemand kan haar daarna wijzigen.
    const tekst = rij.tekst as VastgesteldBesluit;
    const besluit = { ...tekst, volgnummer: rij.volgnummer, ...voorDeInwoner(bekendmaking) };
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
  const verbeteringen = await leesVerbeteringen(trx, [aanvraag]);
  return rijen.map(({ volgnummer, tekst, kanaal, bekendgemaakt_op, bezwaar_tot }) => ({
    volgnummer,
    besluit: tekst as VastgesteldBesluit,
    bekendmaking:
      kanaal === null || bekendgemaakt_op === null || bezwaar_tot === null
        ? undefined
        : naVerbetering(
            bekendmakingUit({ kanaal, bekendgemaakt_op, bezwaar_tot }),
            verbeteringen.get(besluitsleutel({ aanvraag, volgnummer })) ?? [],
          ),
  }));
}

export const heeftBesluit = async (trx: Transaction<Schema>, aanvraag: string): Promise<boolean> =>
  (await trx
    .selectFrom('inkomensbesluit')
    .select('volgnummer')
    .where('aanvraag', '=', aanvraag)
    .limit(1)
    .executeTakeFirst()) !== undefined;
