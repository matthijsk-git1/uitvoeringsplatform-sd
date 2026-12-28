import type { Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import { type Bewaartermijn, INKOMENSRESULTATEN, type Inkomenscategorie } from '../../domain/bewaring.js';
import { uitLijst } from './uit-lijst.js';

// De bewaartermijnen van Inkomen (R-071; ADR-0040; migratie 0110). De tabel is van alle domeinen samen; hier komen alleen de eigen rijen uit.

export async function leesInkomenscategorieen(trx: Transaction<Schema>): Promise<readonly Inkomenscategorie[]> {
  const rijen = await trx
    .selectFrom('bewaarcategorie')
    .select(['nummer', 'omschrijving', 'grondslag', 'resultaat', 'bewaartermijn_jaren', 'bewaartermijn_weken'])
    .where('domein', '=', 'inkomen')
    .execute();
  return rijen.map(({ bewaartermijn_jaren: jaren, bewaartermijn_weken: weken, ...rij }) => ({
    ...rij,
    resultaat: uitLijst(INKOMENSRESULTATEN, rij.resultaat),
    termijn: termijnUit(rij.nummer, jaren, weken),
  }));
}

/** De check op de tabel eist precies één van de twee; een te korte termijn mag nooit stil ontstaan. */
function termijnUit(nummer: string, jaren: number | null, weken: number | null): Bewaartermijn {
  if (jaren !== null && weken === null) return { jaren };
  if (weken !== null && jaren === null) return { weken };
  throw new Error(`Bewaarcategorie ${nummer} heeft geen duidelijke termijn`);
}
