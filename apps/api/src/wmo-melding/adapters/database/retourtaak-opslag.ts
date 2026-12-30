import type { Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import { type AanleidingRetourtaak, AANLEIDINGEN_RETOURTAAK } from '../../domain/taak.js';

// De taak `retourbericht` (R-032 van wmo-aanvraag) voor de verzender van de context wmo-aanvraag: de taak is van de melding, dus alleen
// deze module schrijft haar (ADR-0037, aanvulling 2026-12-30). Los van `meldingpoortIn`, want de verzender draait als de rol
// ketenverzender_<gemeente>. Die leest van een taak en van de afhandeling alleen de kolommen hieronder (migratie 0034 en 0064).

/** De taken bij dit uitgaande bericht; van de afhandeling alleen dát ze er is. */
export async function retourtakenBij(
  trx: Transaction<Schema>,
  bericht: string,
): Promise<{ readonly aanleiding: AanleidingRetourtaak; readonly afgehandeld: boolean }[]> {
  const rijen = await trx
    .selectFrom('taak')
    .leftJoin('taakafhandeling', 'taakafhandeling.taak', 'taak.id')
    .select(['taak.aanleiding', 'taakafhandeling.taak as afhandeling'])
    .where('taak.uitgaand_bericht', '=', bericht)
    .execute();
  return rijen.map((r) => {
    const aanleiding = AANLEIDINGEN_RETOURTAAK.find((a) => a === r.aanleiding);
    if (aanleiding === undefined) throw new Error('Onbekende aanleiding van een taak in de database');
    return { aanleiding, afgehandeld: r.afhandeling !== null };
  });
}

/** De aanroeper houdt het slot op het bericht vast en bepaalde al dat er een taak nodig is (`vraagtNieuweTaak`). */
export async function voegRetourtaakToe(
  trx: Transaction<Schema>,
  taak: { readonly melding: string; readonly bericht: string; readonly aanleiding: AanleidingRetourtaak },
): Promise<void> {
  await trx
    .insertInto('taak')
    .values({
      soort: 'retourbericht',
      melding: taak.melding,
      persoon: null,
      kandidaat: null,
      correctieverzoek: null,
      uitgaand_bericht: taak.bericht,
      aanleiding: taak.aanleiding,
    })
    .execute();
}
